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
