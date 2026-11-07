// Turns punches into shifts, daily and monthly totals, and warnings.
//
// Rules (see docs/que-hace-la-app.md):
//  - A shift runs from clock_in to clock_out. Breaks are subtracted.
//  - Several shifts per day are allowed (split shifts: lunch and dinner).
//  - A shift that crosses midnight counts entirely for the day it started.
//  - Hours above the weekly contracted hours are overtime (full-time) or
//    complementary hours (part-time, which cannot do overtime: Workers'
//    Statute art. 12.4.c). This is a simplification: the real computation
//    depends on the applicable collective agreement.

import { HOUR, dayKey, weekStartKey } from './format.js';

export const PUNCH_TYPES = Object.freeze({
  CLOCK_IN: 'clock_in',
  BREAK_START: 'break_start',
  BREAK_END: 'break_end',
  CLOCK_OUT: 'clock_out',
});

/** An open shift older than this is treated as a forgotten clock-out, not live work. */
export const STALE_OPEN_SHIFT = 16 * HOUR;

const LIMITS = Object.freeze({
  maxDailyWork: 9 * HOUR,         // Workers' Statute art. 34.3
  minRestBetweenDays: 12 * HOUR,  // Workers' Statute art. 34.3
  maxContinuousWork: 6 * HOUR,    // Workers' Statute art. 34.4
});

const ms = (date) => new Date(date).getTime();

/**
 * Builds shifts from one worker's effective punches.
 * Out-of-order punches (e.g. two clock-ins in a row) never throw: they are
 * reported as anomalies so a manager can fix them with a correction.
 */
export function buildShifts(punches, now = new Date()) {
  const sorted = [...punches].sort((a, b) => ms(a.at) - ms(b.at));
  const shifts = [];
  const anomalies = [];
  let open = null;

  const startShift = (p) => ({
    id: p.id, start: p.at, end: null, breaks: [], punches: [p],
    dayKey: dayKey(p.at), corrected: p.status !== 'original',
  });
  const track = (shift, p) => {
    shift.punches.push(p);
    if (p.status !== 'original') shift.corrected = true;
  };

  for (const p of sorted) {
    const onBreak = open?.breaks.some((b) => b.end === null);
    switch (p.type) {
      case PUNCH_TYPES.CLOCK_IN:
        if (open) {
          anomalies.push({ at: p.at, detail: 'missingClockOut', punchId: open.id });
          shifts.push(open);
        }
        open = startShift(p);
        break;
      case PUNCH_TYPES.BREAK_START:
        if (!open || onBreak) { anomalies.push({ at: p.at, detail: 'breakWithoutShift', punchId: p.id }); break; }
        open.breaks.push({ start: p.at, end: null });
        track(open, p);
        break;
      case PUNCH_TYPES.BREAK_END:
        if (!open || !onBreak) { anomalies.push({ at: p.at, detail: 'resumeWithoutBreak', punchId: p.id }); break; }
        open.breaks.find((b) => b.end === null).end = p.at;
        track(open, p);
        break;
      case PUNCH_TYPES.CLOCK_OUT:
        if (!open) { anomalies.push({ at: p.at, detail: 'clockOutWithoutShift', punchId: p.id }); break; }
        for (const b of open.breaks) if (b.end === null) b.end = p.at;
        open.end = p.at;
        track(open, p);
        shifts.push(open);
        open = null;
        break;
      default:
        anomalies.push({ at: p.at, detail: 'unknownType', punchId: p.id });
    }
  }
  if (open) shifts.push(open);

  const lastIndex = shifts.length - 1;
  shifts.forEach((shift, i) => {
    const isLiveCandidate = i === lastIndex && shift.end === null;
    shift.live = isLiveCandidate && ms(now) - ms(shift.start) <= STALE_OPEN_SHIFT;
    shift.open = shift.end === null;
    const until = shift.end ?? (shift.live ? now : null);
    if (until === null) {
      shift.workedMs = 0;
      shift.breakMs = 0;
      return;
    }
    shift.breakMs = shift.breaks.reduce((sum, b) => sum + (ms(b.end ?? until) - ms(b.start)), 0);
    shift.workedMs = Math.max(0, ms(until) - ms(shift.start) - shift.breakMs);
  });

  return { shifts, anomalies };
}

/** 'out', 'working' or 'break', plus since when. */
export function currentStatus(shifts) {
  const last = shifts.at(-1);
  if (!last || !last.live) return { state: 'out', since: null };
  const openBreak = last.breaks.find((b) => b.end === null);
  if (openBreak) return { state: 'break', since: openBreak.start };
  return { state: 'working', since: last.start };
}

/** Only the buttons that make sense right now, so impossible sequences can't be punched. */
export function allowedPunches(state) {
  if (state === 'working') return [PUNCH_TYPES.BREAK_START, PUNCH_TYPES.CLOCK_OUT];
  if (state === 'break') return [PUNCH_TYPES.BREAK_END];
  return [PUNCH_TYPES.CLOCK_IN];
}

/**
 * Daily totals for every day with shifts, classified into ordinary and
 * extra hours by walking each Monday-to-Sunday week in order.
 */
export function dailyTotals(worker, shifts) {
  const days = new Map();
  for (const shift of shifts) {
    if (!days.has(shift.dayKey)) days.set(shift.dayKey, { dayKey: shift.dayKey, shifts: [], workedMs: 0, breakMs: 0 });
    const day = days.get(shift.dayKey);
    day.shifts.push(shift);
    day.workedMs += shift.workedMs;
    day.breakMs += shift.breakMs;
  }

  const weeklyLimit = (worker.weeklyHours ?? 40) * HOUR;
  const cumulativeByWeek = new Map();
  const ordered = [...days.values()].sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  for (const day of ordered) {
    const week = weekStartKey(day.dayKey + 'T12:00');
    const before = cumulativeByWeek.get(week) ?? 0;
    day.ordinaryMs = Math.min(day.workedMs, Math.max(0, weeklyLimit - before));
    day.extraMs = day.workedMs - day.ordinaryMs;
    cumulativeByWeek.set(week, before + day.workedMs);
  }
  return ordered;
}

export const ABSENCE_KINDS = Object.freeze(['vacation', 'sick_leave', 'leave', 'holiday', 'other']);

/**
 * Absences in force: rows that were not cancelled later. Absences are
 * append-only, so a cancellation is a new row whose `cancels` points back.
 */
export function activeAbsences(absences) {
  const cancelled = new Set(absences.filter((a) => a.cancels).map((a) => a.cancels));
  return absences.filter((a) => !a.cancels && !cancelled.has(a.id));
}

/** Map of 'YYYY-MM-DD' -> absence kind for one worker. */
export function absenceByDay(absences, workerId) {
  const days = new Map();
  for (const a of activeAbsences(absences).filter((x) => x.workerId === workerId)) {
    const d = fromKey(a.fromDate);
    while (dayKey(d) <= a.toDate) {
      days.set(dayKey(d), a.kind);
      d.setDate(d.getDate() + 1);
    }
  }
  return days;
}

function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Everything the monthly summary (handed out with the payslip) needs. */
export function monthSummary(worker, shifts, month, absences = []) {
  const absent = absenceByDay(absences, worker.id);
  const worked = dailyTotals(worker, shifts).filter((d) => d.dayKey.startsWith(month));
  const byKey = new Map(worked.map((d) => [d.dayKey, { ...d, absence: absent.get(d.dayKey) ?? null }]));
  for (const [key, kind] of absent) {
    if (key.startsWith(month) && !byKey.has(key)) {
      byKey.set(key, { dayKey: key, shifts: [], workedMs: 0, breakMs: 0, ordinaryMs: 0, extraMs: 0, absence: kind });
    }
  }
  const days = [...byKey.values()].sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  const absenceDays = {};
  for (const d of days) if (d.absence) absenceDays[d.absence] = (absenceDays[d.absence] ?? 0) + 1;
  const totals = days.reduce(
    (t, d) => ({
      workedMs: t.workedMs + d.workedMs,
      ordinaryMs: t.ordinaryMs + d.ordinaryMs,
      extraMs: t.extraMs + d.extraMs,
      breakMs: t.breakMs + d.breakMs,
    }),
    { workedMs: 0, ordinaryMs: 0, extraMs: 0, breakMs: 0 },
  );
  return {
    month,
    days,
    totals: { ...totals, absenceDays },
    extraKind: worker.schedule === 'part' ? 'complementary' : 'extra',
  };
}

/**
 * Possible breaches of the Workers' Statute, for a manager to review.
 * The app never blocks anyone: it only points things out.
 */
export function findWarnings(worker, shifts, anomalies, { since, now = new Date(), absences = [] } = {}) {
  const warnings = [];
  const days = dailyTotals(worker, shifts);
  const absent = absenceByDay(absences, worker.id);

  for (const day of days) {
    if (day.workedMs > 0 && absent.has(day.dayKey)) {
      warnings.push({ type: 'workedDuringAbsence', at: day.shifts[0].start, workerId: worker.id, kind: absent.get(day.dayKey) });
    }
  }

  for (const day of days) {
    if (day.workedMs > LIMITS.maxDailyWork) {
      warnings.push({ type: 'longDay', at: day.shifts[0].start, workerId: worker.id, durationMs: day.workedMs });
    }
  }

  for (let i = 1; i < days.length; i += 1) {
    const prevEnd = days[i - 1].shifts.at(-1).end;
    const nextStart = days[i].shifts[0].start;
    if (!prevEnd) continue;
    const rest = ms(nextStart) - ms(prevEnd);
    if (rest >= 0 && rest < LIMITS.minRestBetweenDays) {
      warnings.push({ type: 'shortRest', at: nextStart, workerId: worker.id, durationMs: rest });
    }
  }

  for (const shift of shifts) {
    const until = shift.end ?? (shift.live ? now : null);
    if (until) {
      let segmentStart = shift.start;
      const longest = [...shift.breaks, { start: until, end: null }].reduce((max, b) => {
        const length = ms(b.start) - ms(segmentStart);
        segmentStart = b.end ?? until;
        return Math.max(max, length);
      }, 0);
      if (longest > LIMITS.maxContinuousWork) {
        warnings.push({ type: 'noBreak', at: shift.start, workerId: worker.id, durationMs: longest });
      }
    }
    if (shift.open && !shift.live) {
      warnings.push({ type: 'openShift', at: shift.start, workerId: worker.id });
    }
  }

  for (const a of anomalies) {
    if (a.detail !== 'missingClockOut') warnings.push({ type: 'anomaly', at: a.at, workerId: worker.id, detail: a.detail });
  }

  return warnings
    .filter((w) => !since || ms(w.at) >= ms(since))
    .sort((a, b) => ms(b.at) - ms(a.at));
}
