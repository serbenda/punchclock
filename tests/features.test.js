// Unit tests for absences, summary receipts, the offline queue and the
// tablet rules of the demo store. Run with `npm test`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zonedDate } from '../js/format.js';

import { HOUR } from '../js/format.js';
import { activeAbsences, buildShifts, findWarnings, monthSummary } from '../js/timesheet.js';
import { receiptStatus, summaryFingerprint } from '../js/receipts.js';
import { enqueueKioskPunch, enqueuePunch, flushKioskQueue, flushQueue, kioskQueue, queuedPunches } from '../js/offline.js';
import { DemoStore } from '../js/store.js';

const local = (y, m, d, h, min = 0) => zonedDate(y, m, d, h, min).toISOString();
const luis = { id: 'luis', role: 'worker', schedule: 'full', weeklyHours: 40 };

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}

test('a cancelled absence is no longer in force, but both rows remain', () => {
  const absences = [
    { id: 'a1', workerId: 'luis', kind: 'vacation', fromDate: '2026-11-10', toDate: '2026-11-12', cancels: null },
    { id: 'a2', workerId: 'luis', kind: 'vacation', fromDate: '2026-11-10', toDate: '2026-11-12', cancels: 'a1' },
    { id: 'a3', workerId: 'luis', kind: 'sick_leave', fromDate: '2026-11-20', toDate: '2026-11-20', cancels: null },
  ];
  assert.deepEqual(activeAbsences(absences).map((a) => a.id), ['a3']);
});

test('monthly summary lists absence days and counts them by kind', () => {
  const absences = [{ id: 'a1', workerId: 'luis', kind: 'vacation', fromDate: '2026-11-10', toDate: '2026-11-12', cancels: null }];
  const { shifts } = buildShifts([
    { id: 'p1', workerId: 'luis', type: 'clock_in', at: local(2026, 11, 9, 9), status: 'original' },
    { id: 'p2', workerId: 'luis', type: 'clock_out', at: local(2026, 11, 9, 17), status: 'original' },
  ], zonedDate(2026, 11, 30));
  const summary = monthSummary(luis, shifts, '2026-11', absences);
  assert.equal(summary.days.length, 4);
  assert.equal(summary.days.filter((d) => d.absence === 'vacation').length, 3);
  assert.deepEqual(summary.totals.absenceDays, { vacation: 3 });
  assert.equal(summary.totals.workedMs, 8 * HOUR);
});

test('working on a day marked as absent raises a warning', () => {
  const absences = [{ id: 'a1', workerId: 'luis', kind: 'sick_leave', fromDate: '2026-11-09', toDate: '2026-11-09', cancels: null }];
  const { shifts, anomalies } = buildShifts([
    { id: 'p1', workerId: 'luis', type: 'clock_in', at: local(2026, 11, 9, 9), status: 'original' },
    { id: 'p2', workerId: 'luis', type: 'clock_out', at: local(2026, 11, 9, 13), status: 'original' },
  ], zonedDate(2026, 11, 30));
  const types = findWarnings(luis, shifts, anomalies, { absences, now: zonedDate(2026, 11, 30) }).map((w) => w.type);
  assert.ok(types.includes('workedDuringAbsence'));
});

test('a receipt matches only the exact summary that was acknowledged', async () => {
  const summary = { month: '2026-10', days: [{ dayKey: '2026-10-01', workedMs: 8 * HOUR, ordinaryMs: 8 * HOUR, extraMs: 0, absence: null }] };
  const fingerprint = await summaryFingerprint(luis, summary);
  const receipts = [{ workerId: 'luis', month: '2026-10', summaryHash: fingerprint, acknowledgedAt: '2026-11-02T10:00:00Z' }];
  assert.equal(receiptStatus(receipts, 'luis', '2026-10', fingerprint).status, 'acknowledged');

  const changed = { ...summary, days: [{ ...summary.days[0], workedMs: 9 * HOUR }] };
  const newFingerprint = await summaryFingerprint(luis, changed);
  assert.notEqual(newFingerprint, fingerprint);
  assert.equal(receiptStatus(receipts, 'luis', '2026-10', newFingerprint).status, 'changed');
  assert.equal(receiptStatus([], 'luis', '2026-10', newFingerprint).status, 'pending');
});

test('offline punches are sent later as technical-incident corrections', async () => {
  const storage = memoryStorage();
  const sent = [];
  const store = { currentWorker: { id: 'luis' }, appendCorrectionAction: async (a) => sent.push(a) };
  enqueuePunch({ workerId: 'luis', type: 'clock_in', at: zonedDate(2026, 11, 7, 12) }, storage);
  enqueuePunch({ workerId: 'marta', type: 'clock_in', at: zonedDate(2026, 11, 7, 12) }, storage);
  assert.equal(queuedPunches('luis', storage).length, 1);

  assert.equal(await flushQueue(store, storage), 1);
  assert.equal(sent[0].kind, 'add');
  assert.equal(sent[0].punchType, 'clock_in');
  assert.match(sent[0].note, /Incidencia técnica/);
  assert.equal(queuedPunches('luis', storage).length, 0);
  assert.equal(queuedPunches('marta', storage).length, 1, "other people's queued punches stay");
});

test('offline queue keeps items when sending fails', async () => {
  const storage = memoryStorage();
  enqueuePunch({ workerId: 'luis', type: 'clock_in', at: new Date() }, storage);
  const failing = { currentWorker: { id: 'luis' }, appendCorrectionAction: async () => { throw new Error('offline'); } };
  assert.equal(await flushQueue(failing, storage), 0);
  assert.equal(queuedPunches('luis', storage).length, 1);
});

test('tablet offline queue: kept without the PIN, sent as the person\'s own proposal, once', async () => {
  const storage = memoryStorage();
  const store = new DemoStore(memoryStorage());
  await store.init();
  const before = store.punches().length;
  const at = new Date(Date.now() - 60 * 60 * 1000);
  const item = enqueueKioskPunch({ workerId: 'luis', type: 'clock_in', at }, storage);
  enqueueKioskPunch({ workerId: 'nobody', type: 'clock_in', at }, storage);
  assert.equal(JSON.stringify(kioskQueue(storage)).includes('pin'), false, 'the PIN is never kept');

  assert.equal(await flushKioskQueue(store, storage), 1);
  assert.equal(kioskQueue(storage).length, 0, 'an unknown person is dropped, not retried for ever');
  assert.equal(store.punches().length, before, 'no punch until the manager confirms');
  const proposal = store.correctionActions().find((a) => a.correctionId === item.id);
  assert.equal(proposal.action, 'propose');
  assert.equal(proposal.by, 'luis');
  assert.equal(proposal.workerId, 'luis');
  assert.match(proposal.note, /PIN/);

  const again = await store.kioskOfflinePunch({ ref: item.id, workerId: 'luis', type: 'clock_in', at, note: 'x' });
  assert.equal(again.duplicate, true);
  assert.equal(store.correctionActions().filter((a) => a.correctionId === item.id).length, 1);
});

test('tablet offline queue keeps items when the network fails again', async () => {
  const storage = memoryStorage();
  enqueueKioskPunch({ workerId: 'luis', type: 'clock_out', at: new Date() }, storage);
  const failing = { kioskOfflinePunch: async () => { throw new Error('offline'); } };
  assert.equal(await flushKioskQueue(failing, storage), 0);
  assert.equal(kioskQueue(storage).length, 1);
});

test('demo tablet: PIN lock after five failures, QR code valid only for its window', async () => {
  const store = new DemoStore(memoryStorage());
  await store.init();
  for (let i = 0; i < 5; i += 1) assert.equal((await store.kioskVerify('marta', '0000')).reason, 'wrong_pin');
  assert.equal((await store.kioskVerify('marta', '3333')).reason, 'locked');

  const ok = await store.kioskPunch('luis', '2222', (await store.kioskVerify('luis', '2222')).state === 'out' ? 'clock_in' : 'clock_out');
  assert.equal(ok.ok, true);
  assert.equal(store.punches().at(-1).via, 'kiosk');

  await store.signInWithPin('marta', '3333');
  const { code } = await store.kioskQr();
  assert.equal((await store.punchWithCode('clock_in', 'deadbeef00')).reason, 'expired_code');
  assert.equal((await store.punchWithCode('clock_in', code)).ok, true);
  assert.equal(store.punches().at(-1).via, 'qr');
});

test('demo inspector can only sign in while access is granted', async () => {
  const store = new DemoStore(memoryStorage());
  await store.init();
  assert.equal((await store.signInWithPin('inspeccion', '9999')).ok, true);
  await store.signInWithPin('ana', '1111');
  await store.setInspectorAccess('inspeccion', 0);
  assert.equal((await store.signInWithPin('inspeccion', '9999')).reason, 'no_access');
  assert.ok(store.accessLog().some((e) => e.action === 'inspector_access_revoked'));
});

test('demo admin: add a person, create their account, edit, lock and deactivate', async () => {
  const store = new DemoStore(memoryStorage());
  await store.init();
  await assert.rejects(store.adminStaff(), /only a manager/);

  await store.signInWithPin('ana', '1111');
  await assert.rejects(store.adminSaveWorker({ name: 'Pepe', role: 'worker' }), /contract type/);
  const id = await store.adminSaveWorker({ name: 'Pepe', role: 'worker', schedule: 'part', weeklyHours: 20 });
  assert.equal((await store.adminStaff()).find((w) => w.id === id).hasPin, false);

  const { demoPin } = await store.adminAccountLink('invite', id, 'pepe@example.com');
  assert.match(demoPin, /^\d{4}$/);
  assert.equal((await store.signInWithPin(id, demoPin)).ok, true);

  await store.signInWithPin('ana', '1111');
  await assert.rejects(store.adminSaveWorker({ id: 'ana', name: 'Ana', role: 'worker', schedule: 'full', weeklyHours: 40 }), /own manager role/);
  await store.adminSaveWorker({ id, name: 'Pepe', role: 'worker', schedule: 'full', weeklyHours: 40 });
  assert.equal(store.findWorker(id).weeklyHours, 40);

  for (let i = 0; i < 5; i += 1) await store.kioskVerify(id, '0000');
  assert.equal((await store.adminStaff()).find((w) => w.id === id).pinLocked, true);
  await store.adminUnlockPin(id);
  assert.equal((await store.kioskVerify(id, demoPin)).ok, true);

  await assert.rejects(store.adminSetActive('ana', false), /deactivate yourself/);
  await store.adminSetActive(id, false);
  assert.equal((await store.signInWithPin(id, demoPin)).ok, false);
  assert.ok(store.accessLog().some((e) => e.action === 'worker_deactivated'));
});

test('demo admin: presence required blocks plain app punches', async () => {
  const store = new DemoStore(memoryStorage());
  await store.init();
  await store.signInWithPin('ana', '1111');
  await store.adminUpdateCompany({ name: 'Bar', requirePresence: true });
  await assert.rejects(store.appendPunch({ workerId: 'marta', type: 'clock_in' }), /presence required/);
  await store.adminUpdateCompany({ name: 'Bar', requirePresence: false });
});

test('demo retention: ask by default, a legal hold needs a reason and stops the delete', async () => {
  const store = new DemoStore(memoryStorage());
  await store.init();
  await assert.rejects(store.retentionStatus(), /only a manager/);
  await store.signInWithPin('ana', '1111');
  const status = await store.retentionStatus();
  assert.equal(status.mode, 'ask');
  assert.equal(status.due, 0, 'the demo records are recent');
  await assert.rejects(store.adminSetRetention({ mode: 'never' }), /unknown retention mode/);
  await assert.rejects(store.adminSetRetention({ mode: 'auto', legalHold: true, note: ' ' }), /needs a reason/);
  await store.adminSetRetention({ mode: 'auto', legalHold: true, note: 'Inspección' });
  assert.equal((await store.retentionStatus()).legalHold, true);
  await assert.rejects(store.retentionPurgeNow(), /legal hold/);
  await store.adminSetRetention({ mode: 'auto', legalHold: false });
  assert.equal((await store.retentionPurgeNow()).punches, 0);
  assert.ok(store.accessLog().some((e) => e.action === 'retention_purge'));
});
