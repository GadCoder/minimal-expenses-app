/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Category, Expense, MonthExpensesResponse } from '@expenses/contracts';

import { createCategoryList, type CategoriesState, withCategory, withDeleted } from '../src/features/categories/categoryList';
import { describeNameFailure, describeRemoveFailure, nameError } from '../src/features/categories/failures';
import { categoryName, categoryOptions } from '../src/features/categories/options';
import { isUnchanged } from '../src/features/expenses/failures';
import { categorySummaries, categorySummary, monthView, savedCopies, withConfirmed } from '../src/features/expenses/monthView';

const category = (id: string, name: string, deleted = false): Category => ({ id, name, deleted });
const food = category('food', 'Comida');
const home = category('home', 'Casa');
const old = category('old', 'Ocio', true);
// The API sends them in alphabetical order.
const all = [home, food, old];

const expense = (id: string, amountCents: number, categoryId: string | null): Expense => ({
  id,
  amountCents,
  categoryId,
  description: id,
  spentOn: '2026-12-26',
  createdAt: '2026-12-26T10:00:00.000Z',
  currency: 'PEN',
  paymentMethod: 'cash',
});

test('sums each category, highest first, including deleted ones and none', () => {
  const list = [
    expense('a', 100, 'food'),
    expense('b', 500, null),
    expense('c', 250, 'old'),
    expense('d', 300, 'food'),
    expense('e', 250, 'home'),
  ];
  const summary = categorySummary(list, all);
  assert.deepEqual(
    summary.map(({ name, cents }) => [name, cents]),
    // Equal amounts stay in alphabetical order.
    [['Sin categoría', 500], ['Comida', 400], ['Casa', 250], ['Ocio', 250]],
  );
  assert.equal(
    summary.reduce((total, item) => total + item.cents, 0),
    list.reduce((total, item) => total + item.amountCents, 0),
  );
});

test('has no summary when it adds nothing or cannot name a category', () => {
  assert.deepEqual(categorySummary([], all), []);
  assert.deepEqual(categorySummary([expense('a', 100, null)], all), []);
  assert.deepEqual(categorySummary([expense('a', 100, 'food')], null), []);
  assert.deepEqual(categorySummary([expense('a', 100, 'food'), expense('b', 1, 'new')], all), []);
});

test('keeps adding up to the total when an expense is confirmed, and leaves pending ones out', () => {
  const data: MonthExpensesResponse = { month: '2026-12', totalCents: 100, totals: { PEN: 100, USD: 0 }, expenses: [expense('a', 100, 'food')] };
  const sum = (month: MonthExpensesResponse) =>
    categorySummary(month.expenses, all).reduce((total, item) => total + item.cents, 0);
  const pending = { ...expense('p', 900, 'home'), status: 'pending' as const, rejection: null };
  assert.deepEqual(monthView('2026-12', data, [pending]).totals, [{ currency: 'PEN', cents: sum(data) }]);

  const confirmed = withConfirmed(data, expense('p', 900, 'home'));
  assert.equal(confirmed.totalCents, 1000);
  assert.equal(sum(confirmed), 1000);
});

test('notices a changed category', () => {
  const values = { amountCents: 100, currency: 'PEN' as const, description: 'Café', spentOn: '2026-12-26', categoryId: 'food' };
  assert.equal(isUnchanged(values, { ...values }), true);
  assert.equal(isUnchanged(values, { ...values, categoryId: 'home' }), false);
  assert.equal(isUnchanged(values, { ...values, categoryId: null as unknown as string }), false);
  assert.equal(isUnchanged({ ...values, categoryId: null as unknown as string }, values), false);

  const data: MonthExpensesResponse = { month: '2026-12', totalCents: 100, totals: { PEN: 100, USD: 0 }, expenses: [expense('a', 100, 'food')] };
  const copy = { ...expense('a', 100, 'food'), status: 'rejected' as const, rejection: 'conflict' as const };
  assert.deepEqual(savedCopies(data, [copy]), [copy]);
  assert.deepEqual(savedCopies(data, [{ ...copy, categoryId: null }]), []);
  assert.deepEqual(savedCopies(data, [{ ...copy, categoryId: 'home' }]), []);
});

test('summarizes each currency on its own, adding up to its total', () => {
  const dollars = (id: string, cents: number, categoryId: string | null): Expense => ({
    ...expense(id, cents, categoryId),
    currency: 'USD',
  });
  const list = [
    dollars('u1', 700, 'home'),
    expense('a', 100, 'food'),
    dollars('u2', 900, null),
    expense('b', 500, null),
  ];
  const summaries = categorySummaries(list, all);
  assert.deepEqual(
    summaries.map(({ currency, items }) => [currency, items.map(({ name, cents }) => [name, cents])]),
    [
      ['PEN', [['Sin categoría', 500], ['Comida', 100]]],
      ['USD', [['Sin categoría', 900], ['Casa', 700]]],
    ],
  );
  for (const { currency, items } of summaries) {
    assert.equal(
      items.reduce((total, item) => total + item.cents, 0),
      list.filter((row) => row.currency === currency).reduce((total, row) => total + row.amountCents, 0),
    );
  }

  // A currency whose summary would add nothing has none.
  const onlyDollars = categorySummaries([expense('a', 100, null), dollars('u', 700, 'home')], all);
  assert.deepEqual(onlyDollars.map(({ currency }) => currency), ['USD']);
  // A category that cannot be named leaves no summary at all.
  assert.deepEqual(categorySummaries([expense('a', 100, 'food'), dollars('u', 700, 'new')], all), []);
  assert.deepEqual(categorySummaries([], all), []);
});

test('offers active categories, and the own one even if deleted or unknown', () => {
  const labels = (...args: Parameters<typeof categoryOptions>) => categoryOptions(...args).map(({ label }) => label);
  assert.deepEqual(labels(all, null, null), ['Sin categoría', 'Casa', 'Comida']);
  // Still offered after choosing another one, so the change can be undone.
  assert.deepEqual(labels(all, 'old', 'food'), ['Sin categoría', 'Casa', 'Comida', 'Ocio (eliminada)']);
  assert.deepEqual(labels(null, null, null), ['Sin categoría']);
  assert.deepEqual(labels(null, 'x', 'x'), ['Sin categoría', 'Categoría actual']);
  assert.deepEqual(categoryOptions(all, 'x', 'x').at(-1), { id: 'x', label: 'Categoría actual' });
});

test('names categories, or says there is none', () => {
  assert.equal(categoryName(all, null), 'Sin categoría');
  assert.equal(categoryName(all, 'old'), 'Ocio');
  assert.equal(categoryName(null, 'food'), undefined);
});

test('checks names and explains failures', () => {
  assert.equal(nameError('  '), 'Escribe un nombre.');
  assert.equal(nameError(`  ${'🐈'.repeat(40)}  `), undefined);
  assert.match(nameError('a'.repeat(41))!, /40/);
  assert.match(describeNameFailure(null), /necesita conexión/);
  assert.match(describeNameFailure(409, 'active'), /Ya existe/);
  assert.match(describeNameFailure(409, 'deleted'), /créala de nuevo/);
  assert.match(describeNameFailure(404), /se eliminó/);
  assert.match(describeRemoveFailure(null), /necesita conexión/);
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** A list whose downloads are answered by hand. */
function setup(kept: Category[] | null = null) {
  const downloads: ReturnType<typeof deferred<Category[]>>[] = [];
  const written: Category[][] = [];
  let state!: CategoriesState;
  const list = createCategoryList({
    download: () => {
      downloads.push(deferred<Category[]>());
      return downloads.at(-1)!.promise;
    },
    cache: { read: async () => kept, write: async (categories) => void written.push(categories) },
    onChange: (next) => (state = next),
  });
  return { list, downloads, written, state: () => state };
}

test('shows the kept categories, and keeps them when a download fails', async () => {
  const { list, downloads, written, state } = setup([food]);
  await list.restore();
  const reload = list.reload();
  downloads[0]!.reject(new Error('offline'));
  await reload;
  assert.deepEqual(state(), { categories: [food], loading: false, failed: true });
  assert.deepEqual(written, []);
});

test('replaces the kept categories with each download, unless it arrived first', async () => {
  const { list, downloads, written, state } = setup([food]);
  const reload = list.reload();
  downloads[0]!.resolve([home]);
  await reload;
  await list.restore();
  await settle();
  assert.deepEqual(state().categories, [home]);
  assert.deepEqual(written, [[home]]);
});

test('ignores a download that started before a change', async () => {
  const { list, downloads, written, state } = setup();
  const first = list.reload();
  downloads[0]!.resolve([home, food]);
  await first;

  const late = list.reload();
  await list.change(async () => ({ ...food, name: 'Alimentos' }), withCategory);
  downloads[1]!.resolve([home, food]);
  await late;
  assert.deepEqual(state().categories, [home, { ...food, name: 'Alimentos' }]);

  // The change downloads again, and that answer does count.
  downloads[2]!.resolve([{ ...food, name: 'Alimentos' }, home]);
  await settle();
  assert.deepEqual(state().categories, [{ ...food, name: 'Alimentos' }, home]);
  assert.deepEqual(written.at(-1), state().categories);
  assert.equal(state().loading, false);
});

test('ignores a download that started while a change was in flight', async () => {
  const { list, downloads, state } = setup();
  const first = list.reload();
  downloads[0]!.resolve([food]);
  await first;

  const request = deferred<void>();
  const change = list.change(
    () => request.promise,
    (categories) => withDeleted(categories, 'food'),
  );
  const during = list.reload();
  request.resolve();
  await change;
  downloads[1]!.resolve([food]);
  await during;
  assert.deepEqual(state().categories, [{ ...food, deleted: true }]);
});

test('downloads again after a change fails', async () => {
  const { list, downloads, state } = setup();
  await assert.rejects(
    list.change(
      async () => {
        throw new Error('404');
      },
      (categories) => categories,
    ),
  );
  downloads[0]!.resolve([old]);
  await settle();
  assert.deepEqual(state().categories, [old]);
});
