// Monthly summary receipts.
//
// When a worker acknowledges their monthly summary, we store a fingerprint
// (SHA-256) of exactly what they saw. If the summary changes afterwards, for
// example because a correction was applied, the fingerprint no longer matches
// and the summary shows as "changed since you acknowledged it".
// Legal basis: Workers' Statute arts. 12.4.c and 35.5 (summary with the payslip).

import { canonicalJson, sha256Hex } from './ledger.js';

export async function summaryFingerprint(worker, summary) {
  return sha256Hex(canonicalJson({
    worker: worker.id,
    month: summary.month,
    days: summary.days.map((d) => [d.dayKey, d.workedMs, d.ordinaryMs, d.extraMs, d.absence ?? null]),
  }));
}

/** 'acknowledged', 'changed' (acknowledged an older version) or 'pending'. */
export function receiptStatus(receipts, workerId, month, fingerprint) {
  const mine = receipts.filter((r) => r.workerId === workerId && r.month === month);
  const current = mine.find((r) => r.summaryHash === fingerprint);
  if (current) return { status: 'acknowledged', at: current.acknowledgedAt };
  if (mine.length) return { status: 'changed', at: mine.at(-1).acknowledgedAt };
  return { status: 'pending', at: null };
}
