import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';

import type { FastifyInstance } from 'fastify';
import type pg from 'pg';

import { buildApp } from '../src/app.js';
import { hashPassword } from '../src/modules/access/password.js';
import { createSessionStore } from '../src/modules/access/sessions.js';
import { createTestDatabase } from './support.js';

const URL = '/api/v1/expenses';

let database: pg.Pool;
let app: FastifyInstance;
let headers: { authorization: string };

const expense = (overrides: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  amountCents: 1250,
  description: 'Menú del día',
  spentOn: '2026-12-15',
  ...overrides,
});

const create = (payload: unknown) =>
  app.inject({ method: 'POST', url: URL, headers, payload: payload as object });

const list = (month: string) => app.inject({ url: `${URL}?month=${month}`, headers });

const rows = async () =>
  (await database.query("SELECT *, to_char(spent_on, 'YYYY-MM-DD') AS day FROM expenses")).rows;

before(async () => {
  database = await createTestDatabase('test_expenses');
  const ownerPasswordHash = await hashPassword('correct horse battery');
  app = await buildApp({ database, config: { ownerPasswordHash, cookieSecure: true, trustProxy: false } });
  const { token } = await createSessionStore(database, ownerPasswordHash).create('android');
  headers = { authorization: `Bearer ${token}` };
});

beforeEach(async () => {
  await database.query('TRUNCATE expenses');
});

after(async () => {
  await app.close();
  await database.end();
});

describe('creation', () => {
  test('stores a cash expense in PEN', async () => {
    const body = expense();
    const response = await create(body);
    assert.equal(response.statusCode, 201);
    assert.equal(response.headers['cache-control'], 'no-store');
    const { createdAt, ...stored } = response.json();
    assert.deepEqual(stored, { ...body, currency: 'PEN', paymentMethod: 'cash' });
    assert.ok(Math.abs(Date.parse(createdAt) - Date.now()) < 60_000);

    const [row] = await rows();
    assert.equal(row.amount_cents, 1250);
    assert.equal(row.day, '2026-12-15');
  });

  test('returns the stored expense when a request is repeated', async () => {
    const body = expense();
    const first = await create(body);
    for (const repeated of [body, { ...body, description: `  ${body.description}\n` }, { ...body, id: body.id.toUpperCase() }]) {
      const response = await create(repeated);
      assert.equal(response.statusCode, 200);
      assert.deepEqual(response.json(), first.json());
    }
    assert.equal((await rows()).length, 1);
  });

  test('rejects a reused ID with different data and changes nothing', async () => {
    const body = expense();
    await create(body);
    const before = await rows();
    for (const change of [{ amountCents: 1251 }, { description: 'Otra cosa' }, { spentOn: '2026-12-16' }]) {
      assert.equal((await create({ ...body, ...change })).statusCode, 409);
    }
    assert.deepEqual(await rows(), before);
  });

  test('creates one row for concurrent identical requests', async () => {
    for (let round = 0; round < 5; round += 1) {
      const body = expense();
      const responses = await Promise.all(Array.from({ length: 10 }, () => create(body)));
      assert.deepEqual(responses.map((response) => response.statusCode).sort(), [...Array(9).fill(200), 201]);
      assert.equal(new Set(responses.map((response) => response.body)).size, 1);
    }
    assert.equal((await rows()).length, 5);
  });

  test('keeps one of two concurrent requests that disagree', async () => {
    const body = expense();
    const responses = await Promise.all([create(body), create({ ...body, amountCents: 99 })]);
    assert.deepEqual(responses.map((response) => response.statusCode).sort(), [201, 409]);
    assert.equal((await rows()).length, 1);
  });

  test('accepts the limits', async () => {
    const valid = [
      { amountCents: 1 },
      { amountCents: 99_999_999 },
      { description: 'a' },
      { description: `  ${'a'.repeat(200)}  ` },
      { description: '🐈'.repeat(200) },
      { spentOn: '2028-02-29' },
      { spentOn: '9999-12-31' },
    ];
    for (const change of valid) {
      const response = await create(expense(change));
      assert.equal(response.statusCode, 201, JSON.stringify(change));
    }
  });

  test('rejects invalid values without converting types', async () => {
    const invalid: Record<string, unknown>[] = [
      { id: undefined },
      { id: 'not-a-uuid' },
      { id: `urn:uuid:${randomUUID()}` },
      { id: [randomUUID()] },
      { amountCents: undefined },
      { amountCents: '100' },
      { amountCents: [100] },
      { amountCents: true },
      { amountCents: null },
      { amountCents: 0 },
      { amountCents: -1 },
      { amountCents: 10.5 },
      { amountCents: 100_000_000 },
      { description: undefined },
      { description: 5 },
      { description: '' },
      { description: ' \t\n ' },
      { description: 'a'.repeat(201) },
      { description: 'a\u0000b' },
      { description: 'a\ud800' },
      { spentOn: undefined },
      { spentOn: 20261215 },
      { spentOn: '2026-02-30' },
      { spentOn: '2027-02-29' },
      { spentOn: '2026-13-01' },
      { spentOn: '2026-1-5' },
      { spentOn: '2026-12-15T00:00:00Z' },
      { spentOn: '0000-01-01' },
    ];
    for (const change of invalid) {
      const response = await create(expense(change));
      assert.equal(response.statusCode, 400, JSON.stringify(change));
    }
    for (const payload of ['null', '[]', '"text"', '{']) {
      const response = await app.inject({
        method: 'POST',
        url: URL,
        headers: { ...headers, 'content-type': 'application/json' },
        payload,
      });
      assert.equal(response.statusCode, 400, payload);
    }
    assert.equal((await rows()).length, 0);
  });

  test('has database constraints matching the API rules', async () => {
    const insert = (columns: Record<string, unknown>) => {
      const row = { id: randomUUID(), amount_cents: 100, description: 'x', spent_on: '2026-12-15', ...columns };
      const names = Object.keys(row);
      return database.query(
        `INSERT INTO expenses (${names.join(', ')}) VALUES (${names.map((_, index) => `$${index + 1}`).join(', ')})`,
        Object.values(row),
      );
    };
    const invalid = [
      { amount_cents: 0 },
      { amount_cents: 100_000_000 },
      { currency: 'USD' },
      { payment_method: 'card' },
      { description: '' },
      { description: ' x' },
      { description: 'a'.repeat(201) },
    ];
    for (const columns of invalid) {
      await assert.rejects(insert(columns), { code: '23514' }, JSON.stringify(columns));
    }
  });
});

describe('monthly list', () => {
  test('holds only the month, with its total', async () => {
    const days = ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01'];
    for (const [index, spentOn] of days.entries()) await create(expense({ spentOn, amountCents: 10 ** index }));

    const response = await list('2026-12');
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['cache-control'], 'no-store');
    const body = response.json();
    assert.equal(body.month, '2026-12');
    assert.equal(body.totalCents, 110);
    assert.deepEqual(body.expenses.map((item: { spentOn: string }) => item.spentOn), ['2026-12-31', '2026-12-01']);
    assert.equal((await list('9999-12')).statusCode, 200);
  });

  test('is empty for a month without expenses', async () => {
    assert.deepEqual((await list('2020-02')).json(), { month: '2020-02', totalCents: 0, expenses: [] });
  });

  test('orders by day, then creation time, then ID', async () => {
    const add = async (description: string, spentOn: string, createdAt: string, id: string = randomUUID()) =>
      database.query(
        'INSERT INTO expenses (id, amount_cents, description, spent_on, created_at) VALUES ($1, 1, $2, $3, $4)',
        [id, description, spentOn, createdAt],
      );
    await add('older day, created last', '2026-12-10', '2026-12-20T00:00:00Z');
    await add('created first', '2026-12-11', '2026-12-11T01:00:00Z');
    await add('tie, lower ID', '2026-12-11', '2026-12-11T02:00:00Z', '00000000-0000-4000-8000-000000000001');
    await add('tie, higher ID', '2026-12-11', '2026-12-11T02:00:00Z', '00000000-0000-4000-8000-000000000002');

    const { expenses } = (await list('2026-12')).json();
    assert.deepEqual(
      expenses.map((item: { description: string }) => item.description),
      ['tie, higher ID', 'tie, lower ID', 'created first', 'older day, created last'],
    );
  });

  test('validates the month', async () => {
    for (const query of ['', '?month=', '?month=2026', '?month=2026-00', '?month=2026-13', '?month=2026-1', '?month=0000-01', '?month=2026-12-01', '?month=2026-12&month=2026-11']) {
      const response = await app.inject({ url: `${URL}${query}`, headers });
      assert.equal(response.statusCode, 400, query);
    }
  });
});

test('requires a session', async () => {
  const requests = [
    { method: 'POST' as const, url: URL, payload: expense() },
    { method: 'GET' as const, url: `${URL}?month=2026-12` },
  ];
  for (const request of requests) {
    for (const credentials of [{}, { authorization: 'Bearer unknown' }]) {
      assert.equal((await app.inject({ ...request, headers: credentials })).statusCode, 401);
    }
  }
  assert.equal((await rows()).length, 0);
});
