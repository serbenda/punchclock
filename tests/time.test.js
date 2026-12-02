// The bar's days and hours are Madrid's whatever the device's time zone (js/format.js). `npm test` also runs
// the whole suite with the clock set to New York, so a function that falls back to the device's zone fails.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  addDayKey, addDays, addMonthKey, dayKey, formatTime, fromDayKey, fromInputValue, monthKey, toInputValue,
  weekStartKey, weekday, zonedDate,
} from '../js/format.js';

test('days, months and times are Madrid\'s', () => {
  const lateNight = '2026-11-30T23:30:00Z'; // 00:30 on 1 December in Madrid (UTC+1)
  assert.equal(dayKey(lateNight), '2026-12-01');
  assert.equal(monthKey(lateNight), '2026-12');
  assert.equal(formatTime(lateNight), '00:30');
  assert.equal(formatTime('2026-07-15T10:00:00Z'), '12:00', 'summer time is UTC+2');
});

test('midnight and wall-clock times across the daylight-saving changes', () => {
  assert.equal(fromDayKey('2026-10-25').toISOString(), '2026-10-24T22:00:00.000Z', 'still summer time at midnight');
  assert.equal(fromDayKey('2026-10-26').toISOString(), '2026-10-25T23:00:00.000Z');
  assert.equal(zonedDate(2026, 3, 29, 12).toISOString(), '2026-03-29T10:00:00.000Z');
  const friday = zonedDate(2026, 10, 23, 20, 15);
  assert.equal(formatTime(addDays(friday, 3)), '20:15', 'adding days keeps the hour over the change');
  assert.equal(dayKey(addDays(friday, 3)), '2026-10-26');
});

test('day and month keys move by the calendar', () => {
  assert.equal(addDayKey('2026-12-31', 1), '2027-01-01');
  assert.equal(addDayKey('2026-03-01', -1), '2026-02-28');
  assert.equal(addMonthKey('2026-01', -1), '2025-12');
  assert.equal(addMonthKey('2026-12', 1), '2027-01');
  assert.equal(weekday('2026-11-30T23:30:00Z'), 2, 'Tuesday 1 December in Madrid');
  assert.equal(weekStartKey('2026-11-29T23:30:00Z'), '2026-11-30', 'Monday 00:30 belongs to the new week');
});

test('the form\'s date and time are read as Madrid time', () => {
  assert.equal(fromInputValue('2026-12-01T00:30').toISOString(), '2026-11-30T23:30:00.000Z');
  assert.equal(toInputValue('2026-11-30T23:30:00Z'), '2026-12-01T00:30');
  assert.equal(fromInputValue(''), null);
});
