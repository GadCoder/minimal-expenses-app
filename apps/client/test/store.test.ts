/// <reference types="node" />
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { openPendingStore } from '../src/offline/store';
import { nodeDatabase } from './support';

const expense = {
  id: '11111111-1111-4111-8111-111111111111',
  amountCents: 1800,
  currency: 'PEN' as const,
  description: "Café '; DROP TABLE pending_expenses; --",
  spentOn: '2026-12-26',
  categoryId: null,
  cardId: null,
  createdAt: '2026-12-26T10:00:00.000Z',
};
const other = { ...expense, id: '22222222-2222-4222-8222-222222222222', createdAt: '2026-12-26T09:00:00.000Z' };

test('keeps expenses across restarts, oldest first', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'expenses-'));
  try {
    const path = join(directory, 'offline.db');
    const first = nodeDatabase(path);
    const store = await openPendingStore(first);
    await store.add(expense);
    await store.add(other);
    first.close();

    const second = nodeDatabase(path);
    const reopened = await openPendingStore(second);
    assert.deepEqual(await reopened.list(), [
      { ...other, status: 'pending', rejection: null },
      { ...expense, status: 'pending', rejection: null },
    ]);
    assert.deepEqual(await second.all('PRAGMA user_version', []), [{ user_version: 4 }]);
    second.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('refuses a database from a newer version', async () => {
  const database = nodeDatabase();
  await database.exec('PRAGMA user_version = 5');
  await assert.rejects(openPendingStore(database));
});

test('saving the same ID again replaces the data', async () => {
  const store = await openPendingStore(nodeDatabase());
  await store.add(expense);
  await store.add({ ...expense, amountCents: 100 });
  assert.equal((await store.list()).length, 1);
  assert.equal((await store.get(expense.id))!.amountCents, 100);
});

test('confirms and rejects only the data that was sent', async () => {
  const store = await openPendingStore(nodeDatabase());
  await store.add(expense);
  assert.equal(await store.correct({ ...expense, amountCents: 2000 }), true);

  await store.confirm(expense);
  await store.reject(expense, 'invalid');
  assert.equal((await store.get(expense.id))!.status, 'pending');

  await store.confirm({ ...expense, amountCents: 2000 });
  assert.equal(await store.get(expense.id), null);
  assert.equal(await store.correct(expense), false);
});

test('a correction makes a rejected expense pending with the same ID', async () => {
  const store = await openPendingStore(nodeDatabase());
  await store.add(expense);
  await store.reject(expense, 'invalid');
  assert.deepEqual(
    [(await store.get(expense.id))!.status, (await store.get(expense.id))!.rejection],
    ['rejected', 'invalid'],
  );

  await store.correct({ ...expense, description: 'Té' });
  assert.deepEqual(await store.list(), [{ ...expense, description: 'Té', status: 'pending', rejection: null }]);
  await store.discard(expense.id);
  assert.deepEqual(await store.list(), []);
});

test('revises only rejected expenses', async () => {
  const store = await openPendingStore(nodeDatabase());
  await store.add(expense);
  assert.equal(await store.revise({ ...expense, amountCents: 1 }), false);
  assert.equal((await store.get(expense.id))!.amountCents, 1800);
  await store.reject(expense, 'conflict');
  assert.equal(await store.revise({ ...expense, amountCents: 1 }), true);
  assert.deepEqual(await store.list(), [{ ...expense, amountCents: 1, status: 'rejected', rejection: 'conflict' }]);
});

test('keeps expenses pending from the first version, without a category and in soles', async () => {
  const database = nodeDatabase();
  // The schema of version 1.
  await database.exec(`CREATE TABLE pending_expenses (
    id TEXT PRIMARY KEY NOT NULL, amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    description TEXT NOT NULL, spent_on TEXT NOT NULL, created_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rejected')),
    rejection TEXT CHECK (rejection IN ('invalid', 'conflict')),
    CHECK ((status = 'rejected') = (rejection IS NOT NULL))
  ) STRICT; PRAGMA user_version = 1;`);
  await database.run(
    'INSERT INTO pending_expenses (id, amount_cents, description, spent_on, created_at) VALUES (?, ?, ?, ?, ?)',
    [expense.id, expense.amountCents, expense.description, expense.spentOn, expense.createdAt],
  );

  const store = await openPendingStore(database);
  assert.deepEqual(await store.list(), [{ ...expense, status: 'pending', rejection: null }]);
  assert.equal(await store.readCategories(), null);
  await store.confirm(expense);
  assert.deepEqual(await store.list(), []);
});

test('replaces the kept categories, also across restarts', async () => {
  const database = nodeDatabase();
  const store = await openPendingStore(database);
  const categories = [{ id: 'a', name: "O'Higgins", deleted: false }, { id: 'b', name: 'Casa', deleted: true }];
  await store.saveCategories(categories);
  await store.saveCategories(categories.slice(1));
  assert.deepEqual(await (await openPendingStore(database)).readCategories(), categories.slice(1));
});

test('stores the category, and protects a change of it', async () => {
  const store = await openPendingStore(nodeDatabase());
  const none = expense;
  const food = { ...expense, categoryId: 'food' };
  const home = { ...expense, categoryId: 'home' };
  const stored = async () => (await store.get(expense.id))?.categoryId;

  // Answers about another category neither remove nor reject the row.
  for (const [current, sent] of [[food, none], [none, food], [home, food]] as const) {
    await store.add(current);
    await store.confirm(sent);
    await store.reject(sent, 'invalid');
    assert.equal((await store.get(expense.id))!.status, 'pending');
    assert.equal(await stored(), current.categoryId);
  }
  // Matching answers do, with and without a category.
  for (const current of [none, food]) {
    await store.add(current);
    await store.reject(current, 'conflict');
    assert.equal((await store.get(expense.id))!.status, 'rejected');
    await store.confirm(current);
    assert.equal(await stored(), undefined);
  }

  await store.add(food);
  await store.correct(home);
  assert.equal(await stored(), 'home');
  await store.reject(home, 'conflict');
  await store.revise(none);
  assert.equal(await stored(), null);
});

test('keeps expenses pending from the previous version in soles', async () => {
  const database = nodeDatabase();
  // The schema of version 2.
  await database.exec(`CREATE TABLE pending_expenses (
    id TEXT PRIMARY KEY NOT NULL, amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    description TEXT NOT NULL, spent_on TEXT NOT NULL, created_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rejected')),
    rejection TEXT CHECK (rejection IN ('invalid', 'conflict')),
    CHECK ((status = 'rejected') = (rejection IS NOT NULL))
  ) STRICT;
  ALTER TABLE pending_expenses ADD COLUMN category_id TEXT;
  CREATE TABLE category_cache (id INTEGER PRIMARY KEY CHECK (id = 1), categories TEXT NOT NULL) STRICT;
  PRAGMA user_version = 2;`);
  await database.run(
    `INSERT INTO pending_expenses (id, amount_cents, description, spent_on, category_id, created_at, status, rejection)
     VALUES (?, ?, ?, ?, ?, ?, 'rejected', 'conflict')`,
    [expense.id, expense.amountCents, expense.description, expense.spentOn, 'food', expense.createdAt],
  );
  await database.run('INSERT INTO category_cache (id, categories) VALUES (1, ?)', ['[]']);

  const store = await openPendingStore(database);
  const kept = { ...expense, categoryId: 'food' };
  assert.deepEqual(await store.list(), [{ ...kept, status: 'rejected', rejection: 'conflict' }]);
  assert.deepEqual(await store.readCategories(), []);
  await store.confirm(kept);
  assert.deepEqual(await store.list(), []);
});

test('stores the currency, and protects a change of only it', async () => {
  const store = await openPendingStore(nodeDatabase());
  const soles = expense;
  const usd = { ...expense, currency: 'USD' as const };
  const stored = async () => (await store.get(expense.id))?.currency;

  // Answers about the other currency neither remove nor reject the row.
  for (const [current, sent] of [[usd, soles], [soles, usd]] as const) {
    await store.add(current);
    await store.confirm(sent);
    await store.reject(sent, 'invalid');
    assert.equal((await store.get(expense.id))!.status, 'pending');
    assert.equal(await stored(), current.currency);
  }

  await store.add(soles);
  await store.add(usd);
  assert.equal(await stored(), 'USD');
  await store.correct(soles);
  assert.equal(await stored(), 'PEN');
  await store.reject(soles, 'conflict');
  await store.revise(usd);
  assert.equal(await stored(), 'USD');
  await store.confirm(soles);
  assert.equal(await stored(), 'USD');
  await store.confirm(usd);
  assert.equal(await stored(), undefined);
});

test('keeps expenses pending from the previous version as direct payments', async () => {
  const database = nodeDatabase();
  // The schema of version 3.
  await database.exec(`CREATE TABLE pending_expenses (
    id TEXT PRIMARY KEY NOT NULL, amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    description TEXT NOT NULL, spent_on TEXT NOT NULL, created_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rejected')),
    rejection TEXT CHECK (rejection IN ('invalid', 'conflict')),
    CHECK ((status = 'rejected') = (rejection IS NOT NULL))
  ) STRICT;
  ALTER TABLE pending_expenses ADD COLUMN category_id TEXT;
  CREATE TABLE category_cache (id INTEGER PRIMARY KEY CHECK (id = 1), categories TEXT NOT NULL) STRICT;
  ALTER TABLE pending_expenses ADD COLUMN currency TEXT NOT NULL DEFAULT 'PEN' CHECK (currency IN ('PEN', 'USD'));
  PRAGMA user_version = 3;`);
  await database.run(
    `INSERT INTO pending_expenses (id, amount_cents, currency, description, spent_on, category_id, created_at)
     VALUES (?, ?, 'USD', ?, ?, 'food', ?)`,
    [expense.id, expense.amountCents, expense.description, expense.spentOn, expense.createdAt],
  );

  const store = await openPendingStore(database);
  const kept = { ...expense, currency: 'USD' as const, categoryId: 'food' };
  assert.deepEqual(await store.list(), [{ ...kept, status: 'pending', rejection: null }]);
  assert.equal(await store.readCards(), null);
  assert.deepEqual(await database.all('PRAGMA user_version', []), [{ user_version: 4 }]);
  await store.confirm(kept);
  assert.deepEqual(await store.list(), []);
});

test('replaces the kept cards, also across restarts, apart from the categories', async () => {
  const database = nodeDatabase();
  const store = await openPendingStore(database);
  const card = { id: 'a', name: "O'Higgins", brand: 'visa' as const, lastFour: '0042', closingDay: 1, paymentDay: 31 };
  const cards = [{ ...card, deleted: false }, { ...card, id: 'b', lastFour: null, deleted: true }];
  await store.saveCards(cards);
  await store.saveCards(cards.slice(1));
  await store.saveCategories([]);
  assert.deepEqual(await (await openPendingStore(database)).readCards(), cards.slice(1));
});

test('stores the card, and protects a change of only it', async () => {
  const store = await openPendingStore(nodeDatabase());
  const cash = expense;
  const visa = { ...expense, cardId: 'visa' };
  const amex = { ...expense, cardId: 'amex' };
  const stored = async () => (await store.get(expense.id))?.cardId;

  // Answers about another card, or none, neither remove nor reject the row.
  for (const [current, sent] of [[visa, cash], [cash, visa], [amex, visa]] as const) {
    await store.add(current);
    await store.confirm(sent);
    await store.reject(sent, 'invalid');
    assert.equal((await store.get(expense.id))!.status, 'pending');
    assert.equal(await stored(), current.cardId);
  }
  // Matching answers do, with and without a card. A missing card counts as none.
  const { cardId: _, ...legacy } = cash;
  for (const [current, sent] of [[cash, cash], [visa, visa], [cash, legacy]] as const) {
    await store.add(current);
    await store.reject(sent, 'conflict');
    assert.equal((await store.get(expense.id))!.status, 'rejected');
    await store.confirm(sent);
    assert.equal(await stored(), undefined);
  }

  await store.add(visa);
  await store.correct(amex);
  assert.equal(await stored(), 'amex');
  await store.reject(amex, 'conflict');
  await store.revise(cash);
  assert.equal(await stored(), null);
  await store.revise(visa);
  assert.equal(await stored(), 'visa');
  // Saving the form again replaces the card too.
  await store.add(amex);
  assert.equal(await stored(), 'amex');
});
