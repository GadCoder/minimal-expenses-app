import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { paymentDate } from '../src/modules/cards/paymentDate.js';

/** Each case is a purchase day and the day it is paid. */
function check(closingDay: number, paymentDay: number, cases: [string, string][]) {
  for (const [spentOn, expected] of cases) {
    assert.equal(paymentDate(spentOn, closingDay, paymentDay), expected, `${spentOn} with ${closingDay}/${paymentDay}`);
  }
}

describe('payment dates', () => {
  test('puts a purchase on the closing day in that statement', () => {
    check(20, 5, [
      ['2027-01-18', '2027-02-05'],
      ['2027-01-20', '2027-02-05'],
      ['2027-01-21', '2027-03-05'],
    ]);
    check(5, 25, [
      ['2027-01-03', '2027-01-25'],
      ['2027-01-05', '2027-01-25'],
      ['2027-01-06', '2027-02-25'],
    ]);
  });

  test('crosses into the next year', () => {
    check(20, 5, [
      ['2026-11-21', '2027-01-05'],
      ['2026-12-20', '2027-01-05'],
      ['2026-12-21', '2027-02-05'],
      ['2026-12-31', '2027-02-05'],
    ]);
    check(5, 25, [['2026-12-06', '2027-01-25']]);
  });

  test('uses the last day of February in leap and ordinary years', () => {
    check(31, 15, [
      ['2027-02-28', '2027-03-15'],
      ['2028-02-28', '2028-03-15'],
      ['2028-02-29', '2028-03-15'],
    ]);
    check(10, 30, [
      ['2027-02-01', '2027-02-28'],
      ['2028-02-01', '2028-02-29'],
      ['2100-02-01', '2100-02-28'],
      ['2000-02-01', '2000-02-29'],
    ]);
    // The clamped closing day still includes its own purchases.
    check(29, 10, [
      ['2027-02-28', '2027-03-10'],
      ['2027-03-01', '2027-04-10'],
      ['2028-02-29', '2028-03-10'],
    ]);
  });

  test('handles days 29 to 31 in shorter months', () => {
    check(30, 10, [
      ['2027-01-30', '2027-02-10'],
      ['2027-01-31', '2027-03-10'],
      ['2027-04-30', '2027-05-10'],
    ]);
    check(31, 31, [
      ['2027-04-30', '2027-05-31'],
      ['2027-05-31', '2027-06-30'],
    ]);
    check(1, 31, [
      ['2027-04-01', '2027-04-30'],
      ['2027-01-02', '2027-02-28'],
    ]);
  });

  test('pays on the following month when both days are equal', () => {
    check(15, 15, [
      ['2027-01-15', '2027-02-15'],
      ['2027-01-16', '2027-03-15'],
    ]);
    check(31, 31, [['2027-01-31', '2027-02-28']]);
    // In February both clamp to the same day, so the payment waits for March.
    check(30, 31, [['2027-02-10', '2027-03-31']]);
    check(31, 31, [['2027-02-10', '2027-03-31']]);
  });

  test('is strictly after the purchase for every day of a leap and an ordinary year', () => {
    const days: string[] = [];
    for (const year of [2027, 2028]) {
      for (let month = 0; month < 12; month += 1) {
        for (let day = 1; day <= new Date(Date.UTC(year, month + 1, 0)).getUTCDate(); day += 1) {
          days.push(new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10));
        }
      }
    }
    for (let closing = 1; closing <= 31; closing += 1) {
      for (let payment = 1; payment <= 31; payment += 1) {
        let previous = '';
        for (const day of days) {
          const paid = paymentDate(day, closing, payment);
          // A later purchase is never paid earlier, and the wait is at most about two months.
          assert.ok(paid > day && paid >= previous, `${day} with ${closing}/${payment}: ${paid}`);
          assert.ok(Date.parse(paid) - Date.parse(day) <= 63 * 86_400_000, `${day} with ${closing}/${payment}: ${paid}`);
          previous = paid;
        }
      }
    }
  });
});
