// Corrections: nothing is ever edited in place.
//
// A correction is a sequence of append-only actions:
//   propose  -> someone asks to amend a punch time, add a missing punch, or void one
//   accept   -> the other party agrees: the correction is applied
//   reject   -> the other party disagrees and writes why
//   enforce  -> after a worker rejects a manager's proposal, the manager may still
//               apply it; the worker's disagreement stays on record next to it
//   withdraw -> the proposer cancels it
//
// Legal basis: draft Royal Decree art. 4.b ("En ausencia de acuerdo, la empresa
// reflejará en el registro la modificación y la persona trabajadora su
// discrepancia") and art. 3.k (authorship of every modification).

import { ROLES } from './roles.js';

export const KINDS = Object.freeze({ AMEND: 'amend', ADD: 'add', VOID: 'void' });

export const STATUS = Object.freeze({
  PENDING: 'pending',     // waiting for the other party
  APPLIED: 'applied',     // in force (accepted, or enforced over a discrepancy)
  REJECTED: 'rejected',   // a worker's proposal the manager turned down
  DISPUTED: 'disputed',   // a manager's proposal the worker turned down
  WITHDRAWN: 'withdrawn',
});

/** Folds the action log into one object per correction with its current status. */
export function deriveCorrections(actions) {
  const byId = new Map();

  for (const action of actions) {
    if (action.action === 'propose') {
      byId.set(action.correctionId, {
        id: action.correctionId,
        kind: action.kind,
        workerId: action.workerId,
        targetPunchId: action.targetPunchId ?? null,
        punchType: action.punchType ?? null,
        at: action.at ?? null,
        reason: action.note,
        proposedBy: action.by,
        proposedAt: action.recordedAt,
        proposedByWorker: action.by === action.workerId,
        status: STATUS.PENDING,
        withDiscrepancy: false,
        history: [action],
      });
      continue;
    }

    const correction = byId.get(action.correctionId);
    if (!correction) continue;
    correction.history.push(action);

    const open = correction.status === STATUS.PENDING;
    switch (action.action) {
      case 'accept':
        if (open) correction.status = STATUS.APPLIED;
        break;
      case 'reject':
        if (open) correction.status = correction.proposedByWorker ? STATUS.REJECTED : STATUS.DISPUTED;
        break;
      case 'enforce':
        if (correction.status === STATUS.DISPUTED) {
          correction.status = STATUS.APPLIED;
          correction.withDiscrepancy = true;
        }
        break;
      case 'withdraw':
        if (open || correction.status === STATUS.DISPUTED) correction.status = STATUS.WITHDRAWN;
        break;
      default:
        break;
    }
  }

  return [...byId.values()];
}

/** The note written when someone rejected the correction, if any. */
export function rejectionNote(correction) {
  return correction.history.find((a) => a.action === 'reject')?.note ?? null;
}

/** Whose answer the correction is waiting for: 'worker', 'manager' or null. */
export function awaitingParty(correction) {
  if (correction.status === STATUS.PENDING) return correction.proposedByWorker ? 'manager' : 'worker';
  if (correction.status === STATUS.DISPUTED) return 'manager';
  return null;
}

/**
 * Accept/reject is for "the other party": a manager answers a worker's own
 * proposal, and the affected worker answers a manager's proposal. Nobody
 * answers their own proposal.
 */
export function canRespond(correction, user) {
  if (correction.status !== STATUS.PENDING || user.id === correction.proposedBy) return false;
  if (correction.proposedByWorker) return user.role === ROLES.MANAGER;
  return user.id === correction.workerId;
}

export function canEnforce(correction, user) {
  return correction.status === STATUS.DISPUTED && user.role === ROLES.MANAGER;
}

export function canWithdraw(correction, user) {
  return user.id === correction.proposedBy
    && (correction.status === STATUS.PENDING || correction.status === STATUS.DISPUTED);
}

/**
 * Applies the corrections in force to the raw punches.
 * Returns the effective punches, each flagged with how it got there:
 *   status 'original' | 'amended' | 'added'
 * Voided punches are left out. The raw punches themselves are never touched.
 */
export function effectivePunches(punches, corrections) {
  const applied = corrections.filter((c) => c.status === STATUS.APPLIED);
  const amendByTarget = new Map();
  const voided = new Set();
  const added = [];

  for (const c of applied) {
    if (c.kind === KINDS.VOID) voided.add(c.targetPunchId);
    if (c.kind === KINDS.AMEND) amendByTarget.set(c.targetPunchId, c);
    if (c.kind === KINDS.ADD) {
      added.push({
        id: `c-${c.id}`,
        workerId: c.workerId,
        type: c.punchType,
        at: c.at,
        status: 'added',
        correctionId: c.id,
        withDiscrepancy: c.withDiscrepancy,
      });
    }
  }

  const result = [];
  for (const p of punches) {
    if (voided.has(p.id)) continue;
    const amend = amendByTarget.get(p.id);
    if (amend) {
      result.push({ ...p, at: amend.at, originalAt: p.at, status: 'amended', correctionId: amend.id, withDiscrepancy: amend.withDiscrepancy });
    } else {
      result.push({ ...p, status: 'original' });
    }
  }

  return [...result, ...added].sort((a, b) => new Date(a.at) - new Date(b.at));
}

/** What happened to each raw punch, for exports: original, amended or voided. */
export function punchFate(punch, corrections) {
  const c = corrections.find((x) => x.status === STATUS.APPLIED && x.targetPunchId === punch.id);
  if (!c) return { status: 'original', effectiveAt: punch.at, correctionId: null };
  if (c.kind === KINDS.VOID) return { status: 'voided', effectiveAt: null, correctionId: c.id };
  return { status: 'amended', effectiveAt: c.at, correctionId: c.id };
}
