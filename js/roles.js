// Who can see and do what.
//
// Legal basis: Workers' Statute art. 34.9 (records available to the worker,
// their legal representatives and the Labour Inspectorate) and draft Royal
// Decree art. 4.e (records must not be accessible to anyone else) and art. 6.

export const ROLES = Object.freeze({
  WORKER: 'worker',
  MANAGER: 'manager',
  INSPECTOR: 'inspector',
  KIOSK: 'kiosk', // the bar's tablet: shows names, PIN pad and QR code; reads no records
});

/** Inspectors only read. Everyone else clocks in for themselves. */
export function canPunch(user) {
  return user.role === ROLES.WORKER || user.role === ROLES.MANAGER;
}

/** Workers see only their own records; managers and inspectors see everyone's. */
export function canViewWorker(user, workerId) {
  if (user.role === ROLES.MANAGER || user.role === ROLES.INSPECTOR) return true;
  return user.id === workerId;
}

export function canViewAll(user) {
  return user.role === ROLES.MANAGER || user.role === ROLES.INSPECTOR;
}

/** Workers can propose corrections to their own records; managers to anyone's. */
export function canPropose(user, workerId) {
  if (user.role === ROLES.MANAGER) return true;
  return user.role === ROLES.WORKER && user.id === workerId;
}

export function canExport(user) {
  return user.role === ROLES.MANAGER || user.role === ROLES.INSPECTOR;
}

export function canVerify(user) {
  return user.role === ROLES.MANAGER || user.role === ROLES.INSPECTOR;
}
