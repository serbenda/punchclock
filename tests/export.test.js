// Unit tests for the CSV export. Run with `npm test`.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { csvCell } from '../js/export.js';

test('a cell that Excel would run as a formula is neutralised', () => {
  assert.equal(csvCell('=HYPERLINK("https://x/?"&A1)'), `"'=HYPERLINK(""https://x/?""&A1)"`);
  assert.equal(csvCell('+1+2'), "'+1+2");
  assert.equal(csvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(csvCell('-x'), "'-x");
});

test('numbers, durations and plain text are left alone', () => {
  assert.equal(csvCell('-1:30'), '-1:30');
  assert.equal(csvCell('7,5'), '7,5');
  assert.equal(csvCell('Entró antes'), 'Entró antes');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell('a;b'), '"a;b"');
});
