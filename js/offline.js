// Clocking in without a connection.
//
// If a punch cannot reach the server, it is kept on this device with the
// device's time. When the connection comes back, each one is sent as a
// correction proposal ("add a missing punch") marked as a technical incident,
// so the manager confirms it. Legal basis: draft Royal Decree art. 4.d
// (technical incidents are recorded by other means and moved to digital later).

import { t } from './i18n.js';
import { formatDateTime } from './format.js';

const KEY = 'punchclock.offline-queue';

function read(storage) {
  try { return JSON.parse(storage.getItem(KEY) ?? '[]'); } catch { return []; }
}

function write(storage, items) {
  storage.setItem(KEY, JSON.stringify(items));
}

export function queuedPunches(workerId, storage = globalThis.localStorage) {
  return read(storage).filter((item) => item.workerId === workerId);
}

export function enqueuePunch({ workerId, type, at }, storage = globalThis.localStorage) {
  const item = { id: crypto.randomUUID(), workerId, type, at: new Date(at).toISOString() };
  write(storage, [...read(storage), item]);
  return item;
}

/**
 * Sends queued punches of the signed-in worker as correction proposals.
 * Stops at the first failure and keeps the rest for next time.
 * @returns {Promise<number>} how many were sent
 */
export async function flushQueue(store, storage = globalThis.localStorage) {
  const me = store.currentWorker;
  if (!me) return 0;
  let sent = 0;
  for (const item of read(storage).filter((i) => i.workerId === me.id)) {
    try {
      await store.appendCorrectionAction({
        action: 'propose',
        correctionId: crypto.randomUUID(),
        kind: 'add',
        workerId: me.id,
        punchType: item.type,
        at: item.at,
        note: t('offlineReason', { when: formatDateTime(item.at) }),
      });
    } catch {
      break;
    }
    write(storage, read(storage).filter((i) => i.id !== item.id));
    sent += 1;
  }
  return sent;
}

// ---------------------------------------------------------------- the bar tablet

// Without network the tablet can't check a PIN. It keeps who, what and the tablet's time (never the PIN) and,
// when the network is back, sends each one with kiosk_offline_punch(): it arrives as that person's own
// proposal to add the punch, which a manager confirms. The item id becomes the proposal id, so a resend
// after a lost response is stored once.
const KIOSK_KEY = 'punchclock.kiosk-queue';

function readKiosk(storage) {
  try { return JSON.parse(storage.getItem(KIOSK_KEY) ?? '[]'); } catch { return []; }
}

export function kioskQueue(storage = globalThis.localStorage) {
  return readKiosk(storage);
}

export function enqueueKioskPunch({ workerId, type, at }, storage = globalThis.localStorage) {
  const item = { id: crypto.randomUUID(), workerId, type, at: new Date(at).toISOString() };
  storage.setItem(KIOSK_KEY, JSON.stringify([...readKiosk(storage), item]));
  return item;
}

/**
 * Sends the tablet's queued punches. Stops at the first network failure and keeps the rest.
 * An item the server refuses for good (unknown person) is dropped so it can't block the queue.
 * @returns {Promise<number>} how many were delivered
 */
export async function flushKioskQueue(store, storage = globalThis.localStorage) {
  let sent = 0;
  for (const item of readKiosk(storage)) {
    let result;
    try {
      result = await store.kioskOfflinePunch({
        ref: item.id, workerId: item.workerId, type: item.type, at: item.at,
        note: t('kioskOfflineReason', { when: formatDateTime(item.at) }),
      });
    } catch {
      break;
    }
    storage.setItem(KIOSK_KEY, JSON.stringify(readKiosk(storage).filter((i) => i.id !== item.id)));
    if (result?.ok) sent += 1;
  }
  return sent;
}
