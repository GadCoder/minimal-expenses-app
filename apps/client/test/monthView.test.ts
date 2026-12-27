/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Expense, MonthExpensesResponse } from '@expenses/contracts';

import { amountText, parseAmount } from '../src/features/expenses/money';
import { monthView, savedCopies, withConfirmed } from '../src/features/expenses/monthView';
import type { PendingExpense } from '../src/offline/types';

const synced = (id: string, spentOn: string, amountCents: number, hour = 10): Expense => ({
  id,
  spentOn,
  amountCents,
  description: id,
  categoryId: null,
  createdAt: `${spentOn}T${hour}:00:00.000Z`,
  currency: 'PEN',
  cardId: null,
  paymentMethod: 'cash',
  paymentDate: null,
});

const dollars = <T extends { currency: string }>(expense: T) => ({ ...expense, currency: 'USD' as const });

const local = (id: string, spentOn: string, amountCents: number, rejected = false): PendingExpense => ({
  id,
  spentOn,
  amountCents,
  description: id,
  categoryId: null,
  cardId: null,
  currency: 'PEN',
  createdAt: `${spentOn}T11:00:00.000Z`,
  status: rejected ? 'rejected' : 'pending',
  rejection: rejected ? 'conflict' : null,
});

const data: MonthExpensesResponse = {
  month: '2026-12',
  totalCents: 700,
  totals: { PEN: 700, USD: 0 },
  expenses: [synced('a', '2026-12-26', 300), synced('b', '2026-12-20', 400)],
};

const ids = (view: ReturnType<typeof monthView>) => view.days.map(({ day, rows }) => [day, rows.map((row) => row.id)]);

test('shows pending expenses on their day without counting them in the total', () => {
  const view = monthView('2026-12', data, [
    local('p', '2026-12-26', 1800),
    local('q', '2026-12-23', 200, true),
    local('next', '2027-01-01', 999),
  ]);
  assert.deepEqual(ids(view), [
    ['2026-12-26', ['p', 'a']],
    ['2026-12-23', ['q']],
    ['2026-12-20', ['b']],
  ]);
  assert.deepEqual(view.totals, [{ currency: 'PEN', cents: 700 }]);
  assert.deepEqual(view.pending, [{ currency: 'PEN', count: 1, cents: 1800 }]);
});

test('has no total while the synchronized expenses are unknown', () => {
  const view = monthView('2026-12', undefined, [local('p', '2026-12-26', 1800)]);
  assert.equal(view.totals, undefined);
  assert.deepEqual(view.pending, [{ currency: 'PEN', count: 1, cents: 1800 }]);
});

test('does not show or count an expense twice', () => {
  const view = monthView('2026-12', data, [local('a', '2026-12-26', 300)]);
  assert.deepEqual(ids(view), [
    ['2026-12-26', ['a']],
    ['2026-12-20', ['b']],
  ]);
  assert.deepEqual(view.pending, []);
});

test('keeps a rejected copy of a listed expense, so it can be reviewed', () => {
  const view = monthView('2026-12', data, [local('a', '2026-12-26', 999, true)]);
  const rows = view.days[0]!.rows;
  assert.deepEqual(rows.map((row) => row.local), ['rejected', undefined]);
  assert.equal(new Set(rows.map((row) => row.key)).size, 2);
  assert.deepEqual(view.totals, [{ currency: 'PEN', cents: 700 }]);
});

test('adds a confirmed expense to its month once', () => {
  const added = withConfirmed(data, synced('p', '2026-12-26', 1800));
  assert.equal(added.totalCents, 2500);
  assert.equal(added.expenses.length, 3);
  assert.equal(withConfirmed(added, synced('p', '2026-12-26', 1800)), added);
  assert.equal(withConfirmed(data, synced('p', '2027-01-01', 1800)), data);
});

test('writes an amount back into the form exactly', () => {
  for (const cents of [1, 5, 100, 1250, 124_850, 99_999_999]) {
    assert.deepEqual(parseAmount(amountText(cents), 'PEN'), { cents });
  }
});

test('finds the local copies the API already holds exactly', () => {
  // After a replacement whose copy could not be removed.
  const replaced = { ...local('a', '2026-12-26', 300, true) };
  const different = local('b', '2026-12-20', 999, true);
  const unknown = local('p', '2026-12-26', 1800);
  assert.deepEqual(savedCopies(data, [replaced, different, unknown]), [replaced]);
  assert.deepEqual(savedCopies(data, [{ ...replaced, description: 'otra' }, { ...replaced, spentOn: '2026-12-25' }]), []);
});

const month = (...expenses: Expense[]): MonthExpensesResponse => {
  const totals = { PEN: 0, USD: 0 };
  for (const { currency, amountCents } of expenses) totals[currency] += amountCents;
  return { month: '2026-12', totalCents: totals.PEN, totals, expenses };
};

test('shows the totals of the currencies in the month, soles first and never added', () => {
  const soles = synced('a', '2026-12-26', 300);
  const usd = dollars(synced('u', '2026-12-20', 500));
  const totals = (data: MonthExpensesResponse, pending: PendingExpense[] = []) =>
    monthView('2026-12', data, pending).totals;

  assert.deepEqual(totals(month(usd, soles)), [
    { currency: 'PEN', cents: 300 },
    { currency: 'USD', cents: 500 },
  ]);
  // No zero in soles for a month in dollars.
  assert.deepEqual(totals(month(usd)), [{ currency: 'USD', cents: 500 }]);
  assert.deepEqual(totals(month(usd), [local('p', '2026-12-26', 100)]), [{ currency: 'USD', cents: 500 }]);
  // With nothing synchronized, zero is shown in the currency of what is pending.
  assert.deepEqual(totals(month(), [dollars(local('p', '2026-12-26', 100))]), [{ currency: 'USD', cents: 0 }]);
  assert.deepEqual(totals(month()), [{ currency: 'PEN', cents: 0 }]);
});

test('counts pending expenses of each currency apart', () => {
  const view = monthView('2026-12', data, [
    dollars(local('u1', '2026-12-26', 500)),
    local('p', '2026-12-26', 1800),
    dollars(local('u2', '2026-12-25', 250)),
    dollars(local('r', '2026-12-25', 999, true)),
  ]);
  assert.deepEqual(view.pending, [
    { currency: 'PEN', count: 1, cents: 1800 },
    { currency: 'USD', count: 2, cents: 750 },
  ]);
});

test('adds a confirmed expense to the total of its currency', () => {
  const added = withConfirmed(data, dollars(synced('p', '2026-12-26', 1800)));
  assert.deepEqual([added.totalCents, added.totals], [700, { PEN: 700, USD: 1800 }]);
  assert.deepEqual(data.totals, { PEN: 700, USD: 0 });
  const soles = withConfirmed(added, synced('q', '2026-12-26', 100));
  assert.deepEqual([soles.totalCents, soles.totals], [800, { PEN: 800, USD: 1800 }]);
});

test('does not take a copy in another currency as saved', () => {
  const copy = local('a', '2026-12-26', 300, true);
  assert.deepEqual(savedCopies(data, [dollars(copy)]), []);
  assert.deepEqual(savedCopies(month(dollars(synced('a', '2026-12-26', 300))), [dollars(copy)]), [dollars(copy)]);
});
