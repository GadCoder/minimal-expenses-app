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

const update = (id: string, payload: unknown) =>
  app.inject({ method: 'PUT', url: `${URL}/${id}`, headers, payload: payload as object });

const remove = (id: string) => app.inject({ method: 'DELETE', url: `${URL}/${id}`, headers });

const deletedIds = async () =>
  (await database.query('SELECT id FROM deleted_expenses ORDER BY id')).rows.map((row) => row.id);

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
  await database.query('TRUNCATE expenses, deleted_expenses');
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
    assert.deepEqual(stored, {
      ...body,
      categoryId: null,
      cardId: null,
      currency: 'PEN',
      paymentMethod: 'cash',
      paymentDate: null,
    });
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
      { currency: 'EUR' },
      { currency: 'usd' },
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
    assert.deepEqual((await list('2020-02')).json(), { month: '2020-02', totalCents: 0, totals: { PEN: 0, USD: 0 }, expenses: [] });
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

describe('editing', () => {
  const fields = { amountCents: 2000, description: 'Cena', spentOn: '2026-12-20' };

  test('replaces the fields and keeps the rest', async () => {
    const body = expense();
    const created = (await create(body)).json();
    const response = await update(body.id.toUpperCase(), { ...fields, description: '  Cena \n' });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.deepEqual(response.json(), { ...created, ...fields });
    assert.deepEqual((await list('2026-12')).json().expenses, [response.json()]);
  });

  test('moves an expense between months, with both totals', async () => {
    const moved = expense({ amountCents: 1000 });
    await create(moved);
    await create(expense({ amountCents: 1 }));
    await create(expense({ amountCents: 30, spentOn: '2027-01-02' }));

    await update(moved.id, { ...fields, spentOn: '2027-01-05' });
    assert.equal((await list('2026-12')).json().totalCents, 1);
    assert.equal((await list('2027-01')).json().totalCents, 2030);
  });

  test('is harmless to repeat, and the last write wins', async () => {
    const body = expense();
    await create(body);
    const first = await update(body.id, fields);
    const again = await update(body.id, fields);
    assert.equal(again.statusCode, 200);
    assert.deepEqual(again.json(), first.json());

    await update(body.id, { ...fields, amountCents: 5 });
    assert.equal((await rows())[0].amount_cents, 5);
    // A retry of the creation now disagrees with what is stored.
    assert.equal((await create(body)).statusCode, 409);
  });

  test('applies the rules of creation without converting types', async () => {
    const body = expense();
    await create(body);
    const before = await rows();
    const invalid: Record<string, unknown>[] = [
      { amountCents: undefined },
      { amountCents: '100' },
      { amountCents: [100] },
      { amountCents: null },
      { amountCents: 0 },
      { amountCents: 10.5 },
      { amountCents: 100_000_000 },
      { description: undefined },
      { description: 5 },
      { description: ' \t ' },
      { description: 'a'.repeat(201) },
      { description: 'a\u0000b' },
      { description: 'a\ud800' },
      { spentOn: undefined },
      { spentOn: 20261215 },
      { spentOn: '2026-02-30' },
      { spentOn: '0000-01-01' },
    ];
    for (const change of invalid) {
      assert.equal((await update(body.id, { ...fields, ...change })).statusCode, 400, JSON.stringify(change));
    }
    for (const payload of ['null', '[]', '"text"', '{']) {
      const response = await app.inject({
        method: 'PUT',
        url: `${URL}/${body.id}`,
        headers: { ...headers, 'content-type': 'application/json' },
        payload,
      });
      assert.equal(response.statusCode, 400, payload);
    }
    for (const id of ['not-a-uuid', `urn:uuid:${body.id}`, `${body.id}0`]) {
      assert.equal((await update(id, fields)).statusCode, 400, id);
      assert.equal((await remove(id)).statusCode, 400, id);
    }
    assert.deepEqual(await rows(), before);
    assert.deepEqual(await deletedIds(), []);
  });

  test('accepts a long description once trimmed', async () => {
    const body = expense();
    await create(body);
    assert.equal((await update(body.id, { ...fields, description: ` ${'🐈'.repeat(200)} ` })).statusCode, 200);
  });

  test('answers 404 for an unknown or deleted ID and stores nothing', async () => {
    assert.equal((await update(randomUUID(), fields)).statusCode, 404);
    const body = expense();
    await create(body);
    await remove(body.id);
    assert.equal((await update(body.id, fields)).statusCode, 404);
    assert.equal((await rows()).length, 0);
  });
});

describe('deletion', () => {
  test('removes the expense from lists and totals, and keeps only its ID', async () => {
    const body = expense();
    await create(body);
    await create(expense({ amountCents: 7 }));

    const response = await remove(body.id);
    assert.equal(response.statusCode, 204);
    assert.equal(response.body, '');
    const month = (await list('2026-12')).json();
    assert.equal(month.totalCents, 7);
    assert.equal(month.expenses.length, 1);
    assert.deepEqual(await deletedIds(), [body.id]);
    const { rows: columns } = await database.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'deleted_expenses'",
    );
    assert.deepEqual(columns.map((column) => column.column_name).sort(), ['deleted_at', 'id']);
  });

  test('is safe to repeat', async () => {
    const body = expense();
    await create(body);
    for (const id of [body.id, body.id, body.id.toUpperCase()]) assert.equal((await remove(id)).statusCode, 204);
    assert.deepEqual(await deletedIds(), [body.id]);
  });

  test('keeps a retried creation from bringing the expense back', async () => {
    const body = expense();
    await create(body);
    await remove(body.id.toUpperCase());
    for (const retry of [body, { ...body, id: body.id.toUpperCase() }, { ...body, amountCents: 1 }]) {
      assert.equal((await create(retry)).statusCode, 410);
    }
    assert.equal((await rows()).length, 0);
  });

  test('also blocks a creation that arrives after deleting an unknown ID', async () => {
    const body = expense();
    assert.equal((await remove(body.id)).statusCode, 204);
    assert.equal((await create(body)).statusCode, 410);
    assert.equal((await rows()).length, 0);
  });

  test('wins over concurrent creation requests', async () => {
    const statuses = new Set<number>();
    for (let round = 0; round < 40; round += 1) {
      const body = expense();
      // Alternates which request starts first, sometimes with the expense already stored.
      if (round % 4 === 3) await create(body);
      const requests = [() => create(body), () => remove(body.id), () => create(body)];
      if (round % 2) requests.reverse();
      const responses = await Promise.all(requests.map((request) => request()));
      for (const response of responses) statuses.add(response.statusCode);
      assert.ok(responses.every((response) => [200, 201, 204, 410].includes(response.statusCode)));
      assert.equal((await create(body)).statusCode, 410);
    }
    assert.equal((await rows()).length, 0);
    assert.equal((await deletedIds()).length, 40);
    assert.ok(statuses.has(204));
  });

  test('waits for a creation in progress, and a creation waits for it', async () => {
    const body = expense();
    // Holds the ID's lock, so both requests queue behind it in a known order.
    const holder = await database.connect();
    const waiting = async (count: number) => {
      for (;;) {
        const { rows: locks } = await holder.query(
          "SELECT count(*)::int AS count FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND database = (SELECT oid FROM pg_database WHERE datname = current_database())",
        );
        if (locks[0].count >= count) return;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    };
    try {
      await holder.query('BEGIN');
      await holder.query("SELECT pg_advisory_xact_lock(hashtext('expense'), hashtext($1))", [body.id]);
      const deletion = remove(body.id).then((response) => response.statusCode);
      await waiting(1);
      const creation = create(body).then((response) => response.statusCode);
      await waiting(2);
      await holder.query('COMMIT');
      assert.deepEqual(await Promise.all([deletion, creation]), [204, 410]);
    } finally {
      holder.release();
    }
  });
});

describe('currencies', () => {
  const fields = { amountCents: 1250, description: 'Menú del día', spentOn: '2026-12-15' };
  const currencies = async () => (await rows()).map((row) => row.currency);

  test('creates and lists an expense in each currency, in PEN when it is left out', async () => {
    for (const [sent, stored] of [['PEN', 'PEN'], ['USD', 'USD'], [undefined, 'PEN']]) {
      const body = expense({ currency: sent });
      const response = await create(body);
      assert.equal(response.statusCode, 201);
      assert.equal(response.json().currency, stored);
      const listed = (await list('2026-12')).json().expenses as { id: string; currency: string }[];
      assert.equal(listed.find(({ id }) => id === body.id)!.currency, stored);
    }
  });

  test('compares the currency when a creation is repeated', async () => {
    const usd = expense({ currency: 'USD' });
    await create(usd);
    assert.equal((await create(usd)).statusCode, 200);
    assert.equal((await create({ ...usd, currency: 'PEN' })).statusCode, 409);
    // Left out, a creation means PEN.
    assert.equal((await create({ ...usd, currency: undefined })).statusCode, 409);

    const soles = expense();
    await create(soles);
    assert.equal((await create({ ...soles, currency: 'PEN' })).statusCode, 200);
    assert.equal((await create({ ...soles, currency: 'USD' })).statusCode, 409);
    assert.deepEqual((await currencies()).sort(), ['PEN', 'USD']);
  });

  test('changes the currency in an update, and keeps it when it is left out', async () => {
    const body = expense({ currency: 'USD' });
    await create(body);
    const kept = await update(body.id, { ...fields, amountCents: 1 });
    assert.equal(kept.json().currency, 'USD');
    assert.equal((await update(body.id, { ...fields, currency: 'PEN' })).json().currency, 'PEN');
    assert.equal((await update(body.id, fields)).json().currency, 'PEN');
    assert.equal((await update(body.id, { ...fields, currency: 'USD' })).json().currency, 'USD');
    assert.deepEqual(await currencies(), ['USD']);
  });

  test('rejects other values without converting types', async () => {
    const body = expense({ currency: 'USD' });
    await create(body);
    const before = await rows();
    for (const currency of ['EUR', 'usd', ' USD', 'US$', '', null, 1, true, ['USD'], { code: 'USD' }]) {
      const label = JSON.stringify(currency);
      assert.equal((await create(expense({ currency }))).statusCode, 400, label);
      assert.equal((await update(body.id, { ...fields, currency })).statusCode, 400, label);
    }
    assert.deepEqual(await rows(), before);
  });

  test('totals each currency apart, and keeps totalCents as the PEN total', async () => {
    const add = (spentOn: string, amountCents: number, currency: string) =>
      create(expense({ spentOn, amountCents, currency }));
    await add('2026-10-01', 100, 'PEN');
    await add('2026-11-01', 200, 'USD');
    await add('2026-11-02', 300, 'USD');
    await add('2026-12-01', 400, 'PEN');
    await add('2026-12-02', 500, 'USD');
    await add('2026-12-03', 99_999_999, 'USD');

    for (const [month, PEN, USD] of [
      ['2026-10', 100, 0],
      ['2026-11', 0, 500],
      ['2026-12', 400, 100_000_499],
    ] as const) {
      const body = (await list(month)).json();
      assert.deepEqual(body.totals, { PEN, USD }, month);
      assert.equal(body.totalCents, PEN, month);
    }
  });
});

test('requires a session', async () => {
  const stored = expense();
  await create(stored);
  const before = await rows();
  const requests = [
    { method: 'POST' as const, url: URL, payload: expense() },
    { method: 'GET' as const, url: `${URL}?month=2026-12` },
    { method: 'PUT' as const, url: `${URL}/${stored.id}`, payload: { amountCents: 1, description: 'x', spentOn: '2026-12-15' } },
    { method: 'DELETE' as const, url: `${URL}/${stored.id}` },
  ];
  for (const request of requests) {
    for (const credentials of [{}, { authorization: 'Bearer unknown' }]) {
      assert.equal((await app.inject({ ...request, headers: credentials })).statusCode, 401);
    }
  }
  assert.deepEqual(await rows(), before);
  assert.deepEqual(await deletedIds(), []);
});
