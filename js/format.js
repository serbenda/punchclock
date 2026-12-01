// Date, time and duration helpers. All dates are handled in the browser's
// local time zone, which for the bar is Europe/Madrid.

import { getLocale } from './i18n.js';

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar day as 'YYYY-MM-DD'. */
export function dayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parses 'YYYY-MM-DD' as local midnight. */
export function fromDayKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Monday of the week that contains the given date, as a day key. */
export function weekStartKey(date) {
  const d = new Date(date);
  const offset = (d.getDay() + 6) % 7; // Monday = 0
  return dayKey(addDays(d, -offset));
}

export function monthKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function formatTime(date) {
  const d = new Date(date);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(date) {
  return new Date(date).toLocaleDateString(getLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(date) {
  return `${formatDate(date)} ${formatTime(date)}`;
}

export function formatLongDate(date) {
  return new Date(date).toLocaleDateString(getLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatDayLabel(key) {
  return fromDayKey(key).toLocaleDateString(getLocale(), { weekday: 'short', day: 'numeric' });
}

export function formatMonthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  const label = new Date(y, m - 1, 1).toLocaleDateString(getLocale(), { month: 'long', year: 'numeric' });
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
