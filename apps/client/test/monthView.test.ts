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
  paymentMethod: 'cash',
});

const local = (id: string, spentOn: string, amountCents: number, rejected = false): PendingExpense => ({
  id,
  spentOn,
  amountCents,
  description: id,
  categoryId: null,
  createdAt: `${spentOn}T11:00:00.000Z`,
  status: rejected ? 'rejected' : 'pending',
  rejection: rejected ? 'conflict' : null,
});

const data: MonthExpensesResponse = {
  month: '2026-12',
  totalCents: 700,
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
  assert.deepEqual([view.totalCents, view.pendingCount, view.pendingCents], [700, 1, 1800]);
});

test('has no total while the synchronized expenses are unknown', () => {
  const view = monthView('2026-12', undefined, [local('p', '2026-12-26', 1800)]);
  assert.equal(view.totalCents, undefined);
  assert.deepEqual([view.pendingCount, view.pendingCents], [1, 1800]);
});

test('does not show or count an expense twice', () => {
  const view = monthView('2026-12', data, [local('a', '2026-12-26', 300)]);
  assert.deepEqual(ids(view), [
    ['2026-12-26', ['a']],
    ['2026-12-20', ['b']],
  ]);
  assert.equal(view.pendingCount, 0);
});

test('keeps a rejected copy of a listed expense, so it can be reviewed', () => {
  const view = monthView('2026-12', data, [local('a', '2026-12-26', 999, true)]);
  const rows = view.days[0]!.rows;
  assert.deepEqual(rows.map((row) => row.local), ['rejected', undefined]);
  assert.equal(new Set(rows.map((row) => row.key)).size, 2);
  assert.equal(view.totalCents, 700);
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
    assert.deepEqual(parseAmount(amountText(cents)), { cents });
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
