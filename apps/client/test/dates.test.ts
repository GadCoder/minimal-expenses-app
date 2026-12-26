/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayLabel, fromDateString, longDate, monthName, shiftMonth, toDateString } from '../src/features/expenses/dates';

test('uses the local calendar day', () => {
  assert.equal(toDateString(new Date(2026, 0, 5, 0, 0)), '2026-01-05');
  assert.equal(toDateString(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('accepts only real days', () => {
  for (const day of ['2026-12-26', '2028-02-29', '0050-01-01']) {
    assert.equal(toDateString(fromDateString(day)!), day);
  }
  for (const day of ['', '2026-02-30', '2027-02-29', '2026-13-01', '0000-01-01', '26-12-2026', '202600-01-01']) {
    assert.equal(fromDateString(day), null, day);
  }
});

test('moves between months and years', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-06', 1), '2026-07');
});

test('names months and days in Spanish', () => {
  assert.equal(monthName('2026-12'), 'Diciembre 2026');
  assert.equal(longDate('2026-12-26'), '26 de diciembre de 2026');
  assert.equal(dayLabel('2026-12-26', '2026-12-26'), 'Hoy');
  assert.equal(dayLabel('2026-12-25', '2026-12-26'), 'Ayer');
  assert.equal(dayLabel('2026-12-31', '2027-01-01'), 'Ayer');
  assert.equal(dayLabel('2026-12-24', '2026-12-26'), 'Jueves 24 de diciembre');
  assert.equal(dayLabel('2026-12-27', '2026-12-26'), 'Domingo 27 de diciembre');
});
