// Workers' representatives (draft royal decree, arts. 4.b and 6.2).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLES, canExport, canPropose, canPunch, canSeeAbsences, canSeeAccessLog, canVerify, canViewAll, isReadOnly,
} from '../js/roles.js';
import { DemoStore } from '../js/store.js';

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}

test('a representative reads the whole record and changes nothing', () => {
  const rep = { id: 'comite', role: ROLES.REPRESENTATIVE };
  assert.equal(canViewAll(rep), true);
  assert.equal(canExport(rep), true);
  assert.equal(canVerify(rep), true);
  assert.equal(isReadOnly(rep), true);
  assert.equal(canPunch(rep), false);
  assert.equal(canPropose(rep, 'luis'), false);
  assert.equal(canSeeAbsences(rep), false, 'sick leave is health data, outside the record');
  assert.equal(canSeeAccessLog(rep), false);
});

test('demo: a worker\'s disagreement is reported to the representatives', async () => {
  const store = new DemoStore(memoryStorage());
  await store.init();
  const pending = store.correctionActions().find((a) => a.action === 'propose' && a.by === 'ana' && a.workerId === 'marta');
  assert.ok(pending, 'the demo has a manager proposal waiting for Marta');

  await store.signInWithPin('marta', '3333');
  await store.appendCorrectionAction({ action: 'reject', correctionId: pending.correctionId, workerId: 'marta', note: 'No es así' });

  await store.signInWithPin('ana', '1111');
  const entry = store.accessLog().find((e) => e.action === 'dispute_to_representatives');
  assert.equal(entry?.detail.correction, pending.correctionId);
  assert.equal(entry?.detail.representatives, 1);

  await store.signInWithPin('comite', '8888');
  assert.equal(store.absences().length, 0, 'the representative does not see absences');
  assert.equal(store.receipts().length, 0);
  assert.ok(store.punches().some((p) => p.workerId === 'luis') && store.punches().some((p) => p.workerId === 'marta'));
});
