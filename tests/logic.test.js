// Unit tests for the parts that carry legal weight: hours, corrections and the
// hash chain. Run with `npm test` (Node 20+, no dependencies).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zonedDate } from '../js/format.js';

import { HOUR, MINUTE } from '../js/format.js';
import { sealEntry, verifyChain } from '../js/ledger.js';
import { buildShifts, currentStatus, allowedPunches, dailyTotals, monthSummary, findWarnings } from '../js/timesheet.js';
import { deriveCorrections, effectivePunches, canRespond, canEnforce, STATUS } from '../js/corrections.js';
import { DemoStore } from '../js/store.js';

const local = (y, m, d, h, min = 0) => zonedDate(y, m, d, h, min).toISOString();
let n = 0;
const punch = (type, at, workerId = 'luis') => ({ id: `p${(n += 1)}`, workerId, type, at, status: 'original' });

const luis = { id: 'luis', role: 'worker', schedule: 'full', weeklyHours: 40 };
const marta = { id: 'marta', role: 'worker', schedule: 'part', weeklyHours: 20 };
const ana = { id: 'ana', role: 'manager' };

test('split shift with a pause and a closing after midnight counts for the start day', () => {
  const punches = [
    punch('clock_in', local(2026, 11, 6, 12)),
    punch('clock_out', local(2026, 11, 6, 16)),
    punch('clock_in', local(2026, 11, 6, 20)),
    punch('break_start', local(2026, 11, 6, 22, 30)),
    punch('break_end', local(2026, 11, 6, 22, 45)),
    punch('clock_out', local(2026, 11, 7, 1, 15)),
  ];
  const { shifts, anomalies } = buildShifts(punches, zonedDate(2026, 11, 7, 12));
  assert.equal(anomalies.length, 0);
  assert.equal(shifts.length, 2);
  const days = dailyTotals(luis, shifts);
  assert.equal(days.length, 1);
  assert.equal(days[0].dayKey, '2026-11-06');
  assert.equal(days[0].workedMs, 9 * HOUR);
  assert.equal(days[0].breakMs, 15 * MINUTE);
});

test('state machine only offers the punches that make sense', () => {
  const now = zonedDate(2026, 11, 7, 13);
  const working = buildShifts([punch('clock_in', local(2026, 11, 7, 12))], now).shifts;
  assert.equal(currentStatus(working).state, 'working');
  assert.deepEqual(allowedPunches('working'), ['break_start', 'clock_out']);
  assert.deepEqual(allowedPunches('break'), ['break_end']);
  assert.deepEqual(allowedPunches('out'), ['clock_in']);
});

test('a forgotten clock-out is not counted as work and raises a warning', () => {
  const now = zonedDate(2026, 11, 9, 12);
  const { shifts, anomalies } = buildShifts([punch('clock_in', local(2026, 11, 6, 20))], now);
  assert.equal(shifts[0].workedMs, 0);
  assert.equal(shifts[0].live, false);
  const warnings = findWarnings(luis, shifts, anomalies, { now });
  assert.ok(warnings.some((w) => w.type === 'openShift'));
});

test('hours above the weekly contract are overtime (full-time) or complementary (part-time)', () => {
  // Five 9-hour days in one week (Mon 2 Nov to Fri 6 Nov 2026) = 45 h.
  const punches = [2, 3, 4, 5, 6].flatMap((d) => [
    punch('clock_in', local(2026, 11, d, 9)), punch('clock_out', local(2026, 11, d, 18)),
  ]);
  const { shifts } = buildShifts(punches, zonedDate(2026, 11, 30));
  const full = monthSummary(luis, shifts, '2026-11');
  assert.equal(full.totals.workedMs, 45 * HOUR);
  assert.equal(full.totals.ordinaryMs, 40 * HOUR);
  assert.equal(full.totals.extraMs, 5 * HOUR);
  assert.equal(full.extraKind, 'extra');

  const part = monthSummary(marta, shifts, '2026-11');
  assert.equal(part.totals.ordinaryMs, 20 * HOUR);
  assert.equal(part.totals.extraMs, 25 * HOUR);
  assert.equal(part.extraKind, 'complementary');
});

test('warnings: short rest, long day, more than 6 hours without a break', () => {
  const punches = [
    punch('clock_in', local(2026, 11, 6, 15)), punch('clock_out', local(2026, 11, 7, 1, 30)), // 10.5 h, no break
    punch('clock_in', local(2026, 11, 7, 11)), punch('clock_out', local(2026, 11, 7, 15)),    // only 9.5 h rest
  ];
  const now = zonedDate(2026, 11, 8);
  const { shifts, anomalies } = buildShifts(punches, now);
  const types = findWarnings(luis, shifts, anomalies, { now }).map((w) => w.type).sort();
  assert.deepEqual(types, ['longDay', 'noBreak', 'shortRest']);
});

test('corrections: manager proposal rejected by the worker can be enforced, keeping the discrepancy', () => {
  const original = punch('clock_out', local(2026, 11, 7, 0, 30), 'marta');
  const actions = [
    { action: 'propose', correctionId: 'c1', kind: 'amend', workerId: 'marta', targetPunchId: original.id, at: local(2026, 11, 7, 0, 0), by: 'ana', note: 'Cierre 00:00', recordedAt: local(2026, 11, 7, 11) },
  ];
  let [c] = deriveCorrections(actions);
  assert.equal(c.status, STATUS.PENDING);
  assert.equal(canRespond(c, { id: 'marta', role: 'worker' }), true);
  assert.equal(canRespond(c, ana), false, 'nobody answers their own proposal');

  actions.push({ action: 'reject', correctionId: 'c1', by: 'marta', note: 'Recogí la sala hasta las 00:30', recordedAt: local(2026, 11, 7, 12) });
  [c] = deriveCorrections(actions);
  assert.equal(c.status, STATUS.DISPUTED);
  assert.equal(canEnforce(c, ana), true);
  assert.deepEqual(effectivePunches([original], [c])[0].at, original.at, 'not applied while disputed');

  actions.push({ action: 'enforce', correctionId: 'c1', by: 'ana', recordedAt: local(2026, 11, 7, 13) });
  [c] = deriveCorrections(actions);
  assert.equal(c.status, STATUS.APPLIED);
  assert.equal(c.withDiscrepancy, true);
  const [effective] = effectivePunches([original], [c]);
  assert.equal(effective.at, local(2026, 11, 7, 0, 0));
  assert.equal(effective.originalAt, original.at, 'the original time is kept');
});

test('corrections: a worker proposal rejected by the manager is not applied', () => {
  const actions = [
    { action: 'propose', correctionId: 'c2', kind: 'add', workerId: 'luis', punchType: 'clock_out', at: local(2026, 11, 6, 23, 40), by: 'luis', note: 'Olvidé fichar', recordedAt: local(2026, 11, 7, 12) },
    { action: 'reject', correctionId: 'c2', by: 'ana', note: 'Cerraste a las 23:00', recordedAt: local(2026, 11, 7, 13) },
  ];
  const [c] = deriveCorrections(actions);
  assert.equal(c.status, STATUS.REJECTED);
  assert.equal(canEnforce(c, ana), false);
  assert.equal(effectivePunches([], [c]).length, 0);
});

test('hash chain detects any change to a past record', async () => {
  const entries = [];
  for (const type of ['clock_in', 'break_start', 'break_end', 'clock_out']) {
    entries.push(await sealEntry({ type, at: local(2026, 11, 7, 12) }, entries.at(-1) ?? null));
  }
  assert.equal((await verifyChain(entries)).ok, true);

  const tampered = entries.map((e) => ({ ...e }));
  tampered[1].at = local(2026, 11, 7, 13);
  const result = await verifyChain(tampered);
  assert.equal(result.ok, false);
  assert.equal(result.brokenAt, 2);

  const removed = entries.filter((_, i) => i !== 2);
  assert.equal((await verifyChain(removed)).ok, false);
});

test('demo seed builds a consistent store with intact chains', async () => {
  const memory = new Map();
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  const store = new DemoStore(storage);
  await store.init();
  assert.ok(store.punches().length > 50);
  const verification = await store.verify();
  assert.equal(verification.punches.ok, true);
  assert.equal(verification.corrections.ok, true);
  assert.equal(typeof store.appendPunch, 'function');
  assert.equal(store.deletePunch, undefined, 'the store offers no way to delete');
});
