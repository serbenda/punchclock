// Who can see and do what.
//
// Legal basis: Workers' Statute art. 34.9 (records available to the worker,
// their legal representatives and the Labour Inspectorate) and draft Royal
// Decree art. 4.e (records must not be accessible to anyone else) and art. 6.

export const ROLES = Object.freeze({
  WORKER: 'worker',
  MANAGER: 'manager',
  INSPECTOR: 'inspector',
  REPRESENTATIVE: 'representative', // works council or staff delegate: reads the whole record
  KIOSK: 'kiosk', // the bar's tablet: shows names, PIN pad and QR code; reads no records
});

/** Roles that read the whole company's working-time record. */
const READERS = [ROLES.MANAGER, ROLES.INSPECTOR, ROLES.REPRESENTATIVE];

/** Inspectors and representatives only read. Everyone else clocks in for themselves. */
export function canPunch(user) {
  return user.role === ROLES.WORKER || user.role === ROLES.MANAGER;
}

/** Workers see only their own records; managers, inspectors and representatives see everyone's. */
export function canViewWorker(user, workerId) {
  return READERS.includes(user.role) || user.id === workerId;
}

export function canViewAll(user) {
  return READERS.includes(user.role);
}

/** Read-only roles: they see everything and change nothing. */
export function isReadOnly(user) {
  return user.role === ROLES.INSPECTOR || user.role === ROLES.REPRESENTATIVE;
}

/**
 * Absences include sick leave (health data) and receipts are about payroll:
 * outside the working-time record, so representatives do not see them.
 */
export function canSeeAbsences(user) {
  return user.role !== ROLES.REPRESENTATIVE && user.role !== ROLES.KIOSK;
}

/** The access log: managers and the inspectorate. */
export function canSeeAccessLog(user) {
  return user.role === ROLES.MANAGER || user.role === ROLES.INSPECTOR;
}

/** Workers can propose corrections to their own records; managers to anyone's. */
export function canPropose(user, workerId) {
  if (user.role === ROLES.MANAGER) return true;
  return user.role === ROLES.WORKER && user.id === workerId;
}

export function canExport(user) {
  return READERS.includes(user.role);
}

export function canVerify(user) {
  return READERS.includes(user.role);
}
