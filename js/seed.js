// Fictional demo data for a test bar, built relative to today so the demo
// always shows recent activity. It deliberately includes the hard cases:
// split shifts, closings after midnight, short rest between days, a part-time
// worker with complementary hours, a forgotten clock-out fixed by a
// correction, corrections waiting for an answer, absences, and the bar's
// tablet account.

import { addDays, atTime, dayKey, formatTime, weekday as weekdayOf } from './format.js';
import { PUNCH_TYPES as P } from './timesheet.js';

const WORKERS = [
  { id: 'ana', name: 'Ana', role: 'manager', schedule: 'full', weeklyHours: 40, pin: '1111' },
  { id: 'luis', name: 'Luis', role: 'worker', schedule: 'full', weeklyHours: 40, pin: '2222' },
  { id: 'marta', name: 'Marta', role: 'worker', schedule: 'part', weeklyHours: 20, pin: '3333' },
  { id: 'comite', name: 'Comité de empresa', role: 'representative', schedule: null, weeklyHours: null, pin: '8888' },
  { id: 'inspeccion', name: 'Inspección', role: 'inspector', schedule: null, weeklyHours: null, pin: '9999' },
  { id: 'tablet', name: 'Tablet del bar', role: 'kiosk', schedule: null, weeklyHours: null, pin: '0000' },
];

const DAY_MS = 24 * 60 * 60 * 1000;

const DAYS_BACK = 21;

/** Local date `daysAgo` days before today at 'HH:MM', optionally on the next day. */
function at(daysAgo, time, nextDay = false) {
  const [h, m] = time.split(':').map(Number);
  return atTime(addDays(new Date(), -daysAgo + (nextDay ? 1 : 0)), h, m);
}

/** Most recent day (at least 1 day ago) that falls on `weekday` (0 = Sunday). */
function lastWeekday(weekday) {
  for (let i = 1; i <= 7; i += 1) if (weekdayOf(addDays(new Date(), -i)) === weekday) return i;
  return 7;
}

export async function seedDemo(store) {
  store.setCompany({ name: 'Bar de prueba (demo)' });
  WORKERS.forEach((w) => store.addWorker({
    ...w,
    // The inspectorate can sign in for the next 7 days; a manager can extend or revoke it.
    accessUntil: w.role === 'inspector' ? new Date(Date.now() + 7 * DAY_MS).toISOString() : null,
  }));

  const punches = [];
  const add = (workerId, type, date, key) => punches.push({ id: crypto.randomUUID(), workerId, type, at: date, key });
  const shift = (workerId, daysAgo, start, end, { endNextDay = false, pause = null, key = null, skipOut = false } = {}) => {
    add(workerId, P.CLOCK_IN, at(daysAgo, start), key && `${key}:in`);
    if (pause) {
      add(workerId, P.BREAK_START, at(daysAgo, pause[0]));
      add(workerId, P.BREAK_END, at(daysAgo, pause[1]));
    }
    if (!skipOut) add(workerId, P.CLOCK_OUT, at(daysAgo, end, endNextDay), key && `${key}:out`);
  };

  const luisMissingOut = lastWeekday(4);   // last Thursday: forgot to clock out
  const luisEarlyStart = lastWeekday(0);   // last Sunday: says he came in earlier
  const martaClosing = lastWeekday(6);     // last Saturday: manager disputes closing time
  const anaLongDay = lastWeekday(3);       // last Wednesday: long day without a break
  const martaExtraThursday = lastWeekday(4);

  for (let daysAgo = DAYS_BACK; daysAgo >= 1; daysAgo -= 1) {
    const weekday = weekdayOf(addDays(new Date(), -daysAgo));

    // Luis: full-time, Wednesday to Sunday, split shifts; Friday and Saturday close late.
    if ([3, 4, 0].includes(weekday)) {
      const key = daysAgo === luisEarlyStart ? 'luisEarly' : null;
      shift('luis', daysAgo, '12:30', '16:30', { key });
      shift('luis', daysAgo, '20:00', '23:30', { skipOut: daysAgo === luisMissingOut });
    }
    if (weekday === 5) {
      shift('luis', daysAgo, '12:00', '16:00');
      shift('luis', daysAgo, '20:00', '01:15', { endNextDay: true, pause: ['22:30', '22:45'] });
    }
    if (weekday === 6) {
      shift('luis', daysAgo, '12:00', '16:00');
      shift('luis', daysAgo, '20:00', '01:45', { endNextDay: true, pause: ['22:30', '22:45'] });
    }

    // Marta: part-time 20 h; dinners Friday to Sunday, plus Saturday lunch.
    if ([5, 6, 0].includes(weekday)) {
      const key = daysAgo === martaClosing ? 'martaClosing' : null;
      shift('marta', daysAgo, '19:30', '00:30', { endNextDay: true, key });
    }
    if (weekday === 6) shift('marta', daysAgo, '13:00', '16:00');
    if (weekday === 4 && daysAgo === martaExtraThursday) shift('marta', daysAgo, '19:30', '00:30', { endNextDay: true });

    // Ana: manager, Tuesday to Saturday mornings with a lunch break.
    if ([2, 4, 5, 6].includes(weekday) || (weekday === 3 && daysAgo !== anaLongDay)) {
      shift('ana', daysAgo, '10:00', '18:00', { pause: ['14:00', '14:30'] });
    }
    if (weekday === 3 && daysAgo === anaLongDay) shift('ana', daysAgo, '10:00', '19:30');
  }

  // Ana is at work right now, so "Ahora" has something to show.
  const now = new Date();
  if (Number(formatTime(now).slice(0, 2)) >= 9) {
    const start = new Date(now.getTime() - 90 * 60 * 1000);
    start.setMinutes(Math.floor(start.getMinutes() / 5) * 5, 0, 0);
    add('ana', P.CLOCK_IN, start);
  }

  const ordered = punches.filter((p) => p.at <= now).sort((a, b) => a.at - b.at);
  const byKey = new Map();
  for (const p of ordered) {
    const entry = await store.appendPunch({ id: p.id, workerId: p.workerId, type: p.type, at: p.at }, { recordedAt: p.at });
    if (p.key) byKey.set(p.key, entry);
  }

  // Corrections, oldest first.
  const actions = [];

  // 1. Luis forgot to clock out on Thursday; he proposed adding it and Ana accepted.
  actions.push({
    recordedAt: at(luisMissingOut - 1, '12:40'),
    fields: { action: 'propose', correctionId: 'demo-1', kind: 'add', workerId: 'luis', punchType: P.CLOCK_OUT,
      at: at(luisMissingOut, '23:40'), by: 'luis', note: 'Olvidé fichar la salida al cerrar.' },
  });
  actions.push({
    recordedAt: at(luisMissingOut - 1, '13:05'),
    fields: { action: 'accept', correctionId: 'demo-1', by: 'ana', note: 'Confirmado con el cierre de caja.' },
  });

  // 2. Luis says he arrived earlier on Sunday to receive a supplier: waiting for Ana.
  const luisEarly = byKey.get('luisEarly:in');
  if (luisEarly) {
    actions.push({
      recordedAt: at(luisEarlyStart, '16:40'),
      fields: { action: 'propose', correctionId: 'demo-2', kind: 'amend', workerId: 'luis', targetPunchId: luisEarly.id,
        at: at(luisEarlyStart, '11:45'), by: 'luis', note: 'Entré antes para recibir al proveedor y no fiché.' },
    });
  }

  // 3. Ana thinks Marta's Saturday closing was earlier: waiting for Marta.
  const martaOut = byKey.get('martaClosing:out');
  if (martaOut) {
    actions.push({
      recordedAt: at(martaClosing - 1, '11:00'),
      fields: { action: 'propose', correctionId: 'demo-3', kind: 'amend', workerId: 'marta', targetPunchId: martaOut.id,
        at: at(martaClosing, '00:00', true), by: 'ana', note: 'La cocina cerró a las 00:00.' },
    });
  }

  actions.sort((a, b) => a.recordedAt - b.recordedAt);
  for (const a of actions.filter((x) => x.recordedAt <= now)) {
    await store.appendCorrectionAction(a.fields, { recordedAt: a.recordedAt });
  }

  // Luis has a week of holidays starting in 10 days; Marta was off sick 9 days ago.
  await store.addAbsence({ workerId: 'luis', kind: 'vacation', fromDate: dayKey(addDays(now, 10)), toDate: dayKey(addDays(now, 14)), note: null },
    { by: 'ana', recordedAt: at(3, '11:00') });
  await store.addAbsence({ workerId: 'marta', kind: 'sick_leave', fromDate: dayKey(addDays(now, -9)), toDate: dayKey(addDays(now, -9)), note: 'Baja de un día' },
    { by: 'ana', recordedAt: at(8, '10:00') });

  return { seededAt: dayKey(now) };
}
