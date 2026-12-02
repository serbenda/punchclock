// Date, time and duration helpers. Calendar days, hours and months are always those of the bar's time zone
// (Europe/Madrid), whatever the device's clock is set to: a phone on another zone, or an inspector reading
// from elsewhere, sees the same days and totals. Instants are stored as UTC by the database.

import { getLocale } from './i18n.js';

export const TIME_ZONE = 'Europe/Madrid';

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const pad = (n) => String(n).padStart(2, '0');

const PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE, hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});

/** Wall-clock parts of an instant in the bar's time zone. */
export function zonedParts(date) {
  const out = {};
  for (const { type, value } of PARTS.formatToParts(new Date(date))) if (type !== 'literal') out[type] = Number(value);
  return { y: out.year, m: out.month, d: out.day, h: out.hour, min: out.minute, s: out.second };
}

/** Offset of the bar's zone from UTC at that instant, in ms (+1 h in winter, +2 h in summer). */
function zoneOffset(ms) {
  const p = zonedParts(ms);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(ms / 1000) * 1000;
}

/** The instant of a wall-clock time in the bar's zone. Day and month overflow roll over (32 Jan = 1 Feb). */
export function zonedDate(y, m, d, h = 0, min = 0) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  const first = guess - zoneOffset(guess);
  return new Date(guess - zoneOffset(first));
}

/** Calendar day in the bar's zone as 'YYYY-MM-DD'. */
export function dayKey(date) {
  const p = zonedParts(date);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

/** Parses 'YYYY-MM-DD' as midnight in the bar's zone. */
export function fromDayKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return zonedDate(y, m, d);
}

/** Moves a day key by whole days: '2026-11-30' + 1 = '2026-12-01'. */
export function addDayKey(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Moves a month key by whole months: '2026-01' - 1 = '2025-12'. */
export function addMonthKey(key, months) {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 7);
}

/** Same wall-clock time `days` calendar days later (a DST change doesn't shift the hour). */
export function addDays(date, days) {
  const p = zonedParts(date);
  const out = zonedDate(p.y, p.m, p.d + days, p.h, p.min);
  return new Date(out.getTime() + p.s * 1000 + (new Date(date).getTime() % 1000));
}

/** That day of `date` in the bar's zone, at h:min. */
export function atTime(date, h, min = 0) {
  const p = zonedParts(date);
  return zonedDate(p.y, p.m, p.d, h, min);
}

/** Day of the week in the bar's zone (0 = Sunday), as Date#getDay. */
export function weekday(date) {
  const [y, m, d] = dayKey(date).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Monday of the week that contains the given date, as a day key. */
export function weekStartKey(date) {
  const offset = (weekday(date) + 6) % 7; // Monday = 0
  return addDayKey(dayKey(date), -offset);
}

export function monthKey(date) {
  return dayKey(date).slice(0, 7);
}

export function formatTime(date) {
  const p = zonedParts(date);
  return `${pad(p.h)}:${pad(p.min)}`;
}

export function formatDate(date) {
  return new Date(date).toLocaleDateString(getLocale(), { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(date) {
  return `${formatDate(date)} ${formatTime(date)}`;
}

export function formatLongDate(date) {
  return new Date(date).toLocaleDateString(getLocale(), { timeZone: TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatDayLabel(key) {
  return fromDayKey(key).toLocaleDateString(getLocale(), { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric' });
}

export function formatMonthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  const label = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(getLocale(), { timeZone: 'UTC', month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** 'YYYY-MM-DD HH:MM' for CSV files: unambiguous and sortable. */
export function formatIsoLocal(date) {
  const d = new Date(date);
  return `${dayKey(d)} ${formatTime(d)}`;
}

/** Value for <input type="datetime-local">. */
export function toInputValue(date) {
  return `${dayKey(date)}T${formatTime(date)}`;
}

/** Reads <input type="datetime-local"> as a time in the bar's zone. */
export function fromInputValue(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value ?? '');
  if (!match) return null;
  const [y, m, d, h, min] = match.slice(1).map(Number);
  return zonedDate(y, m, d, h, min);
}

export function formatDuration(ms) {
  const totalMinutes = Math.round(Math.max(0, ms) / MINUTE);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${pad(m)} min`;
}

/** Compact 'H:MM' used in tables. */
export function formatHm(ms) {
  const totalMinutes = Math.round(Math.max(0, ms) / MINUTE);
  return `${Math.floor(totalMinutes / 60)}:${pad(totalMinutes % 60)}`;
}

const HTML_ESCAPES = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' });

/** Text for HTML content and quoted attributes: the five characters HTML gives meaning to, escaped in one pass. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}
