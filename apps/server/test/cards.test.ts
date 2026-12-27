import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import type { FastifyInstance } from 'fastify';
import { runner } from 'node-pg-migrate';
import type pg from 'pg';

import { buildApp } from '../src/app.js';
import { migrate } from '../src/migrate.js';
import { hashPassword } from '../src/modules/access/password.js';
import { createSessionStore } from '../src/modules/access/sessions.js';
import { createTestDatabase } from './support.js';

const SCHEMA = 'test_cards';
const URL = '/api/v1/cards';
const EXPENSES = '/api/v1/expenses';

let database: pg.Pool;
let app: FastifyInstance;
let headers: { authorization: string };

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
const request = (method: Method, url: string, payload?: unknown) =>
  app.inject({ method, url, headers, ...(payload === undefined ? {} : { payload: payload as object }) });

const card = (overrides: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  name: 'BCP',
  brand: 'visa',
  lastFour: '4821',
  closingDay: 20,
  paymentDay: 5,
  ...overrides,
});
const fields = (overrides: Record<string, unknown> = {}) => {
  const { id: _, ...rest } = card(overrides);
  return rest;
};
const create = (body: unknown) => request('POST', URL, body);
const change = (id: string, body: unknown) => request('PUT', `${URL}/${id}`, body);
const remove = (id: string) => request('DELETE', `${URL}/${id}`);
const list = async () => (await request('GET', URL)).json().cards as Record<string, unknown>[];
const added = async (overrides: Record<string, unknown> = {}): Promise<string> => {
  const body = card(overrides);
  assert.equal((await create(body)).statusCode, 201);
  return body.id;
};

const expense = (overrides: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  amountCents: 1250,
  description: 'Menú del día',
  spentOn: '2027-01-18',
  ...overrides,
});
const expenseFields = (overrides: Record<string, unknown> = {}) => {
  const { id: _, ...rest } = expense(overrides);
  return rest;
};
const addExpense = (body: object) => request('POST', EXPENSES, body);
const updateExpense = (id: string, body: object) => request('PUT', `${EXPENSES}/${id}`, body);
const month = async (value = '2027-01') => (await request('GET', `${EXPENSES}?month=${value}`)).json().expenses;
const stored = async (id: string) =>
  (await database.query('SELECT card_id, payment_method FROM expenses WHERE id = $1', [id])).rows[0];
const count = async (table: string) => (await database.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

before(async () => {
  database = await createTestDatabase(SCHEMA);
  const ownerPasswordHash = await hashPassword('correct horse battery');
  app = await buildApp({ database, config: { ownerPasswordHash, cookieSecure: true, trustProxy: false } });
  const { token } = await createSessionStore(database, ownerPasswordHash).create('android');
  headers = { authorization: `Bearer ${token}` };
});

beforeEach(async () => {
  await database.query('TRUNCATE expenses, deleted_expenses, cards');
});

after(async () => {
  await app.close();
  await database.end();
});

test('the migration keeps existing expenses as cash without a card', async () => {
  const schema = 'test_cards_upgrade';
  const url = new globalThis.URL(process.env.DATABASE_URL ?? database.options.connectionString!);
  url.pathname = '/expenses_test';
  await database.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  try {
    // The five migrations that came before this one.
    await runner({
      databaseUrl: url.toString(),
      dir: fileURLToPath(new globalThis.URL('../migrations', import.meta.url)),
      direction: 'up',
      count: 5,
      schema,
      createSchema: true,
      migrationsSchema: schema,
      migrationsTable: 'pgmigrations',
      log: () => {},
    });
    await database.query(
      `INSERT INTO ${schema}.expenses (id, amount_cents, description, spent_on) VALUES ($1, 1, 'Antes', '2026-12-01')`,
      [randomUUID()],
    );
    await migrate(url.toString(), () => {}, schema);
    const { rows } = await database.query(`SELECT description, card_id, payment_method FROM ${schema}.expenses`);
    assert.deepEqual(rows, [{ description: 'Antes', card_id: null, payment_method: 'cash' }]);
  } finally {
    await database.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  }
});

describe('list and creation', () => {
  test('creates a card with a trimmed name and no full number', async () => {
    const body = card({ name: '  BCP \n', lastFour: '0042' });
    const response = await create({ ...body, id: body.id.toUpperCase() });
    assert.equal(response.statusCode, 201);
    assert.equal(response.headers['cache-control'], 'no-store');
    const expected = { ...body, name: 'BCP', deleted: false };
    assert.deepEqual(response.json(), expected);
    const get = await request('GET', URL);
    assert.equal(get.headers['cache-control'], 'no-store');
    assert.deepEqual(get.json(), { cards: [expected] });
  });

  test('accepts a card without digits, left out or null', async () => {
    for (const lastFour of [null, undefined]) {
      const response = await create(card({ lastFour }));
      assert.equal(response.statusCode, 201);
      assert.equal(response.json().lastFour, null);
    }
  });

  test('sorts as Spanish does, with repeated names in a stable order', async () => {
    for (const name of ['Zeta', 'Ñandú', 'árbol', 'Nube', 'Oso']) await added({ name, lastFour: null });
    await added({ name: 'BCP', lastFour: '9000' });
    await added({ name: 'BCP', lastFour: '1000' });
    assert.deepEqual(
      (await list()).map(({ name, lastFour }) => `${name} ${lastFour ?? ''}`.trim()),
      ['árbol', 'BCP 1000', 'BCP 9000', 'Nube', 'Ñandú', 'Oso', 'Zeta'],
    );
  });

  test('accepts the limits of every field', async () => {
    const valid = [
      { name: 'a' },
      { name: `  ${'b'.repeat(40)}  ` },
      { name: '🐈'.repeat(40) },
      { closingDay: 1, paymentDay: 31 },
      { closingDay: 31, paymentDay: 1 },
      ...['visa', 'mastercard', 'amex', 'diners', 'other'].map((brand) => ({ brand })),
    ];
    for (const overrides of valid) assert.equal((await create(card(overrides))).statusCode, 201, JSON.stringify(overrides));
  });

  test('rejects other values without converting types, and unknown fields', async () => {
    const id = await added();
    const before = await list();
    const invalid: Record<string, unknown>[] = [
      { name: '' },
      { name: ' \t ' },
      { name: 'a'.repeat(41) },
      { name: 'a\u0000b' },
      { name: 'a\ud800' },
      { name: 5 },
      { name: undefined },
      { brand: 'Visa' },
      { brand: 'elo' },
      { brand: null },
      { brand: undefined },
      { lastFour: '482' },
      { lastFour: '48210' },
      { lastFour: '48a1' },
      { lastFour: ' 4821' },
      { lastFour: '4821\n' },
      { lastFour: '١٢٣٤' },
      { lastFour: '' },
      { lastFour: 4821 },
      ...[0, 32, -1, 1.5, '20', null, true, undefined].flatMap((value) => [
        { closingDay: value },
        { paymentDay: value },
      ]),
      { number: '4111111111111111' },
      { cardNumber: '4111111111111111' },
      { deleted: false },
    ];
    for (const overrides of invalid) {
      const message = JSON.stringify(overrides);
      assert.equal((await create(card(overrides))).statusCode, 400, message);
      assert.equal((await change(id, fields(overrides))).statusCode, 400, message);
    }
    for (const overrides of [{ id: undefined }, { id: 'no' }, { id: [randomUUID()] }]) {
      assert.equal((await create(card(overrides))).statusCode, 400, JSON.stringify(overrides));
    }
    // The ID of an update is only in the path.
    assert.equal((await change(id, card())).statusCode, 400);
    for (const payload of ['null', '[]', '"text"', '{']) {
      const response = await app.inject({
        method: 'POST',
        url: URL,
        headers: { ...headers, 'content-type': 'application/json' },
        payload,
      });
      assert.equal(response.statusCode, 400, payload);
    }
    assert.deepEqual(await list(), before);
  });

  test('has database constraints matching the API rules', async () => {
    const insert = (columns: Record<string, unknown>) => {
      const row = { id: randomUUID(), name: 'x', brand: 'visa', closing_day: 1, payment_day: 1, ...columns };
      const names = Object.keys(row);
      return database.query(
        `INSERT INTO cards (${names.join(', ')}) VALUES (${names.map((_, index) => `$${index + 1}`).join(', ')})`,
        Object.values(row),
      );
    };
    const invalid = [
      { name: '' },
      { name: ' x' },
      { name: 'a'.repeat(41) },
      { brand: 'elo' },
      { last_four: '123' },
      { last_four: '12345' },
      { last_four: 'abcd' },
      { closing_day: 0 },
      { closing_day: 32 },
      { payment_day: 0 },
      { payment_day: 32 },
    ];
    for (const columns of invalid) await assert.rejects(insert(columns), { code: '23514' }, JSON.stringify(columns));

    const id = await added();
    const expenseRow = (method: string, cardId: string | null) =>
      database.query(
        `INSERT INTO expenses (id, amount_cents, description, spent_on, payment_method, card_id)
         VALUES ($1, 1, 'x', '2027-01-01', $2, $3)`,
        [randomUUID(), method, cardId],
      );
    await assert.rejects(expenseRow('card', null), { code: '23514' });
    await assert.rejects(expenseRow('cash', id), { code: '23514' });
    await assert.rejects(expenseRow('card', randomUUID()), { code: '23503' });
    await expenseRow('card', id);
  });

  test('answers a repeated creation with 200, and other data with 409', async () => {
    const body = card();
    const first = await create(body);
    for (const repeated of [body, { ...body, name: ` ${body.name} ` }, { ...body, id: body.id.toUpperCase() }]) {
      const response = await create(repeated);
      assert.equal(response.statusCode, 200);
      assert.deepEqual(response.json(), first.json());
    }
    for (const other of [{ name: 'BBVA' }, { brand: 'amex' }, { lastFour: null }, { closingDay: 21 }, { paymentDay: 6 }]) {
      assert.equal((await create({ ...body, ...other })).statusCode, 409, JSON.stringify(other));
    }
    assert.deepEqual(await list(), [first.json()]);
  });

  test('creates one card for concurrent identical requests', async () => {
    for (let round = 0; round < 5; round += 1) {
      const body = card();
      const responses = await Promise.all(Array.from({ length: 8 }, () => create(body)));
      assert.deepEqual(responses.map((response) => response.statusCode).sort(), [...Array(7).fill(200), 201]);
    }
    assert.equal(await count('cards'), 5);
  });

  test('does not bring a deleted card back when its creation is repeated', async () => {
    const body = card();
    await create(body);
    await remove(body.id);
    const response = await create(body);
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().deleted, true);
    assert.equal((await create({ ...body, name: 'Otra' })).statusCode, 409);
    assert.deepEqual(await list(), [{ ...body, deleted: true }]);
  });
});

describe('changing and deleting', () => {
  test('replaces every field of an active card', async () => {
    const id = await added();
    const next = { name: 'BBVA', brand: 'mastercard', lastFour: '0007', closingDay: 1, paymentDay: 28 };
    const response = await change(id.toUpperCase(), { ...next, name: ' BBVA ' });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { id, ...next, deleted: false });
    assert.equal((await change(id, fields({ lastFour: undefined }))).json().lastFour, null);
  });

  test('answers 404 for an unknown or deleted card', async () => {
    assert.equal((await change(randomUUID(), fields())).statusCode, 404);
    const id = await added();
    await remove(id);
    assert.equal((await change(id, fields({ name: 'Otra' }))).statusCode, 404);
    assert.equal((await change('not-a-uuid', fields())).statusCode, 400);
    assert.equal((await remove('not-a-uuid')).statusCode, 400);
    assert.equal((await list())[0]!.name, 'BCP');
  });

  test('only marks a card as deleted, and can repeat it', async () => {
    const id = await added();
    const body = expense({ cardId: id });
    await addExpense(body);
    for (const target of [id, id.toUpperCase(), randomUUID()]) {
      const response = await remove(target);
      assert.equal(response.statusCode, 204);
      assert.equal(response.body, '');
    }
    assert.deepEqual((await list()).map(({ deleted }) => deleted), [true]);
    assert.deepEqual(await stored(body.id), { card_id: id, payment_method: 'card' });
    assert.equal((await month())[0].paymentDate, '2027-02-05');
  });
});

describe('expenses paid with a card', () => {
  test('derives the payment method and date', async () => {
    const id = await added();
    const plain = expense();
    const explicit = expense({ cardId: null });
    const paid = expense({ cardId: id.toUpperCase() });
    const responses = [await addExpense(plain), await addExpense(explicit), await addExpense(paid)];
    assert.deepEqual(responses.map((response) => response.statusCode), [201, 201, 201]);
    assert.deepEqual(
      responses.map((response) => {
        const { cardId, paymentMethod, paymentDate } = response.json();
        return [cardId, paymentMethod, paymentDate];
      }),
      [
        [null, 'cash', null],
        [null, 'cash', null],
        [id, 'card', '2027-02-05'],
      ],
    );
    assert.deepEqual(await stored(paid.id), { card_id: id, payment_method: 'card' });
    const listed = Object.fromEntries((await month()).map((item: { id: string; paymentDate: string }) => [item.id, item.paymentDate]));
    assert.deepEqual(listed, { [plain.id]: null, [explicit.id]: null, [paid.id]: '2027-02-05' });
  });

  test('never takes the payment method or date from the request', async () => {
    const body = expense({ paymentMethod: 'card', paymentDate: '2030-01-01' });
    const response = await addExpense(body);
    assert.equal(response.statusCode, 201);
    assert.equal(response.json().paymentMethod, 'cash');
    assert.equal(response.json().paymentDate, null);
  });

  test('accepts a deleted card and refuses an unknown or malformed one', async () => {
    const id = await added();
    await remove(id);
    const body = expense({ cardId: id });
    assert.equal((await addExpense(body)).statusCode, 201);
    for (const cardId of [randomUUID(), 'not-a-uuid', '', 5, ['x'], false]) {
      assert.equal((await addExpense(expense({ cardId }))).statusCode, 400, JSON.stringify(cardId));
      assert.equal((await updateExpense(body.id, expenseFields({ cardId }))).statusCode, 400, JSON.stringify(cardId));
    }
    // Also when the expense ID is already stored.
    assert.equal((await addExpense({ ...body, cardId: randomUUID() })).statusCode, 400);
    assert.equal(await count('expenses'), 1);
    assert.equal((await stored(body.id)).card_id, id);
  });

  test('keeps the card when an update leaves it out, and removes it with null', async () => {
    const [first, second] = [await added(), await added({ name: 'BBVA', closingDay: 5, paymentDay: 25 })];
    const body = expense({ cardId: first });
    await addExpense(body);

    // As the previous app does.
    const kept = await updateExpense(body.id, expenseFields({ amountCents: 1 }));
    assert.equal(kept.statusCode, 200);
    assert.equal(kept.json().cardId, first);
    assert.equal(kept.json().paymentMethod, 'card');

    const other = await updateExpense(body.id, expenseFields({ cardId: second }));
    assert.deepEqual([other.json().cardId, other.json().paymentDate], [second, '2027-02-25']);

    const cash = await updateExpense(body.id, expenseFields({ cardId: null }));
    assert.deepEqual([cash.json().cardId, cash.json().paymentMethod, cash.json().paymentDate], [null, 'cash', null]);
    assert.deepEqual(await stored(body.id), { card_id: null, payment_method: 'cash' });
    assert.equal((await updateExpense(body.id, expenseFields())).json().paymentMethod, 'cash');

    await remove(first);
    assert.equal((await updateExpense(body.id, expenseFields({ cardId: first }))).json().cardId, first);
    assert.equal((await updateExpense(randomUUID(), expenseFields({ cardId: second }))).statusCode, 404);
  });

  test('compares the card when a creation is repeated', async () => {
    const [first, second] = [await added(), await added()];
    const body = expense({ cardId: first });
    await addExpense(body);
    assert.equal((await addExpense(body)).statusCode, 200);
    assert.equal((await addExpense({ ...body, cardId: first.toUpperCase() })).statusCode, 200);
    for (const cardId of [second, null, undefined]) {
      assert.equal((await addExpense({ ...body, cardId })).statusCode, 409, String(cardId));
    }
    const plain = expense();
    await addExpense(plain);
    assert.equal((await addExpense({ ...plain, cardId: null })).statusCode, 200);
    assert.equal((await addExpense({ ...plain, cardId: first })).statusCode, 409);
  });

  test('recalculates payment dates when the card changes', async () => {
    const id = await added();
    const body = expense({ cardId: id });
    await addExpense(body);
    assert.equal((await month())[0].paymentDate, '2027-02-05');
    await change(id, fields({ closingDay: 10, paymentDay: 28 }));
    assert.equal((await month())[0].paymentDate, '2027-02-28');
    const repeated = await addExpense(body);
    assert.equal(repeated.statusCode, 200);
    assert.equal(repeated.json().paymentDate, '2027-02-28');
  });

  test('counts a card purchase in the month it was made', async () => {
    const id = await added();
    await addExpense(expense({ cardId: id, spentOn: '2027-01-31' }));
    const january = (await request('GET', `${EXPENSES}?month=2027-01`)).json();
    assert.equal(january.totals.PEN, 1250);
    assert.equal(january.expenses[0].paymentDate, '2027-03-05');
    assert.equal((await month('2027-03')).length, 0);
  });
});

test('requires a session', async () => {
  const id = await added();
  const before = await list();
  const requests = [
    { method: 'GET' as const, url: URL },
    { method: 'POST' as const, url: URL, payload: card() },
    { method: 'PUT' as const, url: `${URL}/${id}`, payload: fields({ name: 'Otra' }) },
    { method: 'DELETE' as const, url: `${URL}/${id}` },
  ];
  for (const attempt of requests) {
    for (const credentials of [{}, { authorization: 'Bearer unknown' }]) {
      assert.equal((await app.inject({ ...attempt, headers: credentials })).statusCode, 401);
    }
  }
  assert.deepEqual(await list(), before);
});
