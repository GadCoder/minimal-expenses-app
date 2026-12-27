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

const SCHEMA = 'test_categories';
const URL = '/api/v1/categories';
const EXPENSES = '/api/v1/expenses';

let database: pg.Pool;
let app: FastifyInstance;
let headers: { authorization: string };
let seeded: { name: string; deleted_at: Date | null }[];

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
const request = (method: Method, url: string, payload?: unknown) =>
  app.inject({ method, url, headers, ...(payload === undefined ? {} : { payload: payload as object }) });

const create = (name: unknown) => request('POST', URL, { name });
const rename = (id: string, name: unknown) => request('PUT', `${URL}/${id}`, { name });
const remove = (id: string) => request('DELETE', `${URL}/${id}`);
const list = async () =>
  (await request('GET', URL)).json().categories as { id: string; name: string; deleted: boolean }[];
const added = async (name: string): Promise<string> => (await create(name)).json().id;

const expense = (overrides: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  amountCents: 1250,
  description: 'Menú del día',
  spentOn: '2026-12-15',
  ...overrides,
});
const fields = (overrides: Record<string, unknown> = {}) => ({
  amountCents: 1250,
  description: 'Menú del día',
  spentOn: '2026-12-15',
  ...overrides,
});
const addExpense = (body: object) => request('POST', EXPENSES, body);
const updateExpense = (id: string, body: object) => request('PUT', `${EXPENSES}/${id}`, body);
const storedCategory = async (id: string) =>
  (await database.query('SELECT category_id FROM expenses WHERE id = $1', [id])).rows[0].category_id;

before(async () => {
  // Starts from an empty schema, so the seeded categories are the migration's own.
  const first = await createTestDatabase(SCHEMA);
  await first.query(`DROP SCHEMA ${SCHEMA} CASCADE`);
  await first.end();
  database = await createTestDatabase(SCHEMA);
  seeded = (await database.query('SELECT name, deleted_at FROM categories')).rows;

  const ownerPasswordHash = await hashPassword('correct horse battery');
  app = await buildApp({ database, config: { ownerPasswordHash, cookieSecure: true, trustProxy: false } });
  const { token } = await createSessionStore(database, ownerPasswordHash).create('android');
  headers = { authorization: `Bearer ${token}` };
});

beforeEach(async () => {
  await database.query('TRUNCATE expenses, deleted_expenses, categories');
});

after(async () => {
  await app.close();
  await database.end();
});

test('the migration seeds four active categories', () => {
  assert.deepEqual(seeded.map(({ name }) => name).sort(), ['Casa', 'Comida', 'Salud', 'Transporte']);
  assert.ok(seeded.every(({ deleted_at }) => deleted_at === null));
});

test('the migrations keep existing expenses, without a category and in soles', async () => {
  const schema = 'test_categories_upgrade';
  const url = new globalThis.URL(process.env.DATABASE_URL ?? database.options.connectionString!);
  url.pathname = '/expenses_test';
  await database.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  try {
    // The three migrations that came before this one.
    await runner({
      databaseUrl: url.toString(),
      dir: fileURLToPath(new globalThis.URL('../migrations', import.meta.url)),
      direction: 'up',
      count: 3,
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
    const { rows } = await database.query(`SELECT description, category_id, currency FROM ${schema}.expenses`);
    assert.deepEqual(rows, [{ description: 'Antes', category_id: null, currency: 'PEN' }]);
  } finally {
    await database.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  }
});

describe('list and creation', () => {
  test('creates trimmed names and sorts them as Spanish does', async () => {
    for (const name of ['Zapatos', 'Ñoquis', 'árbol', 'Nube', 'Oso', '  Barco \n']) {
      const response = await create(name);
      assert.equal(response.statusCode, 201);
      assert.equal(response.headers['cache-control'], 'no-store');
      assert.deepEqual(Object.keys(response.json()).sort(), ['deleted', 'id', 'name']);
    }
    const response = await request('GET', URL);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.deepEqual(
      response.json().categories.map((category: { name: string }) => category.name),
      ['árbol', 'Barco', 'Nube', 'Ñoquis', 'Oso', 'Zapatos'],
    );
  });

  test('accepts the limits and rejects other values without converting types', async () => {
    for (const name of ['a', `  ${'b'.repeat(40)}  `, '🐈'.repeat(40)]) {
      assert.equal((await create(name)).statusCode, 201, name);
    }
    const id = await added('Casa');
    const before = await list();
    const invalid = ['', ' \t ', 'a'.repeat(41), 'a\u0000b', 'a\ud800', '\udc00', 5, true, null, ['x'], undefined];
    for (const name of invalid) {
      assert.equal((await create(name)).statusCode, 400, JSON.stringify(name));
      assert.equal((await rename(id, name)).statusCode, 400, JSON.stringify(name));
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
    assert.deepEqual(await list(), before);
  });

  test('has database constraints matching the API rules', async () => {
    const insert = (name: string) =>
      database.query('INSERT INTO categories (id, name) VALUES ($1, $2)', [randomUUID(), name]);
    for (const name of ['', ' x', 'a'.repeat(41)]) await assert.rejects(insert(name), { code: '23514' }, name);
    await insert('Árbol');
    await assert.rejects(insert('ÁRBOL'), { code: '23505' });
  });

  test('refuses the name of an active category, whatever its case', async () => {
    await create('Educación');
    for (const name of ['Educación', 'EDUCACIÓN', ' educación ']) {
      const response = await create(name);
      assert.equal(response.statusCode, 409, name);
      assert.equal(response.json().conflict, 'active');
    }
    assert.deepEqual((await list()).map(({ name }) => name), ['Educación']);
  });

  test('restores a deleted category with the new capitalization', async () => {
    const id = await added('Viajes');
    await remove(id);
    const response = await create(' VIAJES ');
    assert.equal(response.statusCode, 201);
    assert.deepEqual(response.json(), { id, name: 'VIAJES', deleted: false });
    assert.deepEqual(await list(), [response.json()]);
  });

  test('creates a name once under concurrent requests', async () => {
    for (let round = 0; round < 10; round += 1) {
      const name = `Ronda ${round}`;
      // Half of the rounds restore a deleted one.
      if (round % 2) await remove(await added(name));
      const responses = await Promise.all(Array.from({ length: 10 }, (_, i) => create(i % 2 ? name : name.toUpperCase())));
      assert.deepEqual(responses.map((response) => response.statusCode).sort(), [201, ...Array(9).fill(409)]);
    }
    assert.equal((await list()).length, 10);
    assert.ok((await list()).every(({ deleted }) => !deleted));
  });
});

describe('renaming and deleting', () => {
  test('renames, including only the capitalization', async () => {
    const id = await added('comida');
    for (const name of ['Comida', 'Alimentos']) {
      const response = await rename(id.toUpperCase(), ` ${name} `);
      assert.equal(response.statusCode, 200);
      assert.deepEqual(response.json(), { id, name, deleted: false });
    }
  });

  test('says whether an active or a deleted category has the name', async () => {
    const id = await added('Ocio');
    await added('Casa');
    await remove(await added('Viajes'));
    const before = await list();
    for (const [name, conflict] of [['CASA', 'active'], ['viajes', 'deleted']]) {
      const response = await rename(id, name);
      assert.equal(response.statusCode, 409);
      assert.equal(response.json().conflict, conflict);
    }
    assert.deepEqual(await list(), before);
  });

  test('lets only one of two concurrent renames take a name', async () => {
    const [a, b] = [await added('A'), await added('B')];
    const responses = await Promise.all([rename(a, 'Nuevo'), rename(b, 'nuevo')]);
    assert.deepEqual(responses.map((response) => response.statusCode).sort(), [200, 409]);
  });

  test('answers 404 for an unknown or deleted category', async () => {
    assert.equal((await rename(randomUUID(), 'X')).statusCode, 404);
    const id = await added('Ocio');
    await added('Casa');
    await remove(id);
    // Also when the new name is taken.
    for (const name of ['Y', 'Casa']) assert.equal((await rename(id, name)).statusCode, 404, name);
    assert.equal((await rename('not-a-uuid', 'X')).statusCode, 400);
    assert.equal((await remove('not-a-uuid')).statusCode, 400);
  });

  test('only marks a category as deleted, and can repeat it', async () => {
    const id = await added('Ocio');
    const body = expense({ categoryId: id });
    await addExpense(body);
    for (const target of [id, id.toUpperCase(), randomUUID()]) {
      const response = await remove(target);
      assert.equal(response.statusCode, 204);
      assert.equal(response.body, '');
    }
    assert.deepEqual(await list(), [{ id, name: 'Ocio', deleted: true }]);
    assert.equal(await storedCategory(body.id), id);
  });
});

describe('expense categories', () => {
  test('stores and lists an expense with or without one', async () => {
    const id = await added('Comida');
    const plain = expense();
    const explicit = expense({ categoryId: null });
    const categorized = expense({ categoryId: id.toUpperCase() });
    const responses = [await addExpense(plain), await addExpense(explicit), await addExpense(categorized)];
    assert.deepEqual(responses.map((response) => response.statusCode), [201, 201, 201]);
    assert.deepEqual(responses.map((response) => response.json().categoryId), [null, null, id]);

    const month = (await request('GET', `${EXPENSES}?month=2026-12`)).json();
    const byId = Object.fromEntries(month.expenses.map((item: { id: string; categoryId: string }) => [item.id, item.categoryId]));
    assert.deepEqual(byId, { [plain.id]: null, [explicit.id]: null, [categorized.id]: id });
  });

  test('accepts a deleted category and refuses an unknown or malformed one', async () => {
    const id = await added('Ocio');
    await remove(id);
    const body = expense({ categoryId: id });
    assert.equal((await addExpense(body)).statusCode, 201);

    for (const categoryId of [randomUUID(), 'not-a-uuid', '', 5, ['x'], false]) {
      assert.equal((await addExpense(expense({ categoryId }))).statusCode, 400, JSON.stringify(categoryId));
      assert.equal((await updateExpense(body.id, fields({ categoryId }))).statusCode, 400, JSON.stringify(categoryId));
    }
    // Also when the expense ID is already stored.
    assert.equal((await addExpense({ ...body, categoryId: randomUUID() })).statusCode, 400);
    assert.equal((await database.query('SELECT count(*)::int AS count FROM expenses')).rows[0].count, 1);
    assert.equal(await storedCategory(body.id), id);
  });

  test('keeps the category when an update leaves it out, and removes it with null', async () => {
    const [first, second] = [await added('Comida'), await added('Casa')];
    const body = expense({ categoryId: first });
    await addExpense(body);

    const kept = await updateExpense(body.id, fields({ amountCents: 1 }));
    assert.equal(kept.statusCode, 200);
    assert.equal(kept.json().categoryId, first);
    assert.equal((await updateExpense(body.id, fields({ categoryId: second }))).json().categoryId, second);
    assert.equal((await updateExpense(body.id, fields({ categoryId: null }))).json().categoryId, null);
    assert.equal(await storedCategory(body.id), null);
    assert.equal((await updateExpense(body.id, fields())).json().categoryId, null);

    // A deleted category can be assigned again, as a kept one is.
    await remove(first);
    assert.equal((await updateExpense(body.id, fields({ categoryId: first }))).json().categoryId, first);
    assert.equal((await updateExpense(randomUUID(), fields({ categoryId: second }))).statusCode, 404);
  });

  test('compares the category when a creation is repeated', async () => {
    const [first, second] = [await added('Comida'), await added('Casa')];
    const body = expense({ categoryId: first });
    await addExpense(body);
    assert.equal((await addExpense(body)).statusCode, 200);
    assert.equal((await addExpense({ ...body, categoryId: first.toUpperCase() })).statusCode, 200);
    // Left out means none, which is not what is stored.
    for (const categoryId of [second, null, undefined]) {
      assert.equal((await addExpense({ ...body, categoryId })).statusCode, 409, String(categoryId));
    }

    const plain = expense();
    await addExpense(plain);
    assert.equal((await addExpense({ ...plain, categoryId: null })).statusCode, 200);
    assert.equal((await addExpense({ ...plain, categoryId: first })).statusCode, 409);
  });

  test('keeps the category of an expense when it is renamed', async () => {
    const id = await added('Comida');
    const body = expense({ categoryId: id });
    await addExpense(body);
    await rename(id, 'Alimentos');
    assert.equal(await storedCategory(body.id), id);
  });
});

test('requires a session', async () => {
  const id = await added('Comida');
  const before = await list();
  const requests = [
    { method: 'GET' as const, url: URL },
    { method: 'POST' as const, url: URL, payload: { name: 'Otra' } },
    { method: 'PUT' as const, url: `${URL}/${id}`, payload: { name: 'Otra' } },
    { method: 'DELETE' as const, url: `${URL}/${id}` },
  ];
  for (const attempt of requests) {
    for (const credentials of [{}, { authorization: 'Bearer unknown' }]) {
      assert.equal((await app.inject({ ...attempt, headers: credentials })).statusCode, 401);
    }
  }
  assert.deepEqual(await list(), before);
});
