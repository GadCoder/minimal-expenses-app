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
  description: "Café '; DROP TABLE pending_expenses; --",
  spentOn: '2026-12-26',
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
    assert.deepEqual(await second.all('PRAGMA user_version', []), [{ user_version: 1 }]);
    second.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('refuses a database from a newer version', async () => {
  const database = nodeDatabase();
  await database.exec('PRAGMA user_version = 2');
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
