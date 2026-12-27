/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Expense } from '@expenses/contracts';

import { openPendingStore } from '../src/offline/store';
import { classifyFailure, createSyncRunner, RETRY_DELAYS_MS, type Send } from '../src/offline/sync';
import type { PendingExpense } from '../src/offline/types';
import { nodeDatabase } from './support';

const failure = (status: number | null, retryAfterSeconds?: number) =>
  Object.assign(new Error(`status ${status}`), { status, retryAfterSeconds });

const expense = (number: number, amountCents = 100) => ({
  id: `00000000-0000-4000-8000-00000000000${number}`,
  amountCents,
  currency: 'PEN' as 'PEN' | 'USD',
  description: `Gasto ${number}`,
  spentOn: '2026-12-26',
  categoryId: null as string | null,
  cardId: null as string | null,
  createdAt: `2026-12-26T10:00:0${number}.000Z`,
});

const saved = (sent: PendingExpense): Expense => ({
  id: sent.id,
  amountCents: sent.amountCents,
  description: sent.description,
  spentOn: sent.spentOn,
  categoryId: sent.categoryId,
  cardId: sent.cardId,
  createdAt: sent.createdAt,
  currency: sent.currency,
  paymentMethod: sent.cardId ? 'card' : 'cash',
  paymentDate: sent.cardId ? '2027-01-05' : null,
});

/** Behaves like the API: one expense per ID, and 409 for other data. */
function fakeApi() {
  const rows = new Map<string, Expense>();
  const requests: string[] = [];
  const send: Send = async (sent) => {
    requests.push(sent.id);
    const existing = rows.get(sent.id);
    if (!existing) rows.set(sent.id, saved(sent));
    else if (existing.amountCents !== sent.amountCents) throw failure(409);
    return rows.get(sent.id)!;
  };
  return { rows, requests, send };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

async function setup(...numbers: number[]) {
  const store = await openPendingStore(nodeDatabase());
  for (const number of numbers) await store.add(expense(number));
  const confirmed: string[] = [];
  const deleted = { count: 0 };
  const timers: { ms: number; callback: () => void; cancelled: boolean }[] = [];
  const runner = createSyncRunner({
    store: async () => store,
    onChange: () => {},
    onConfirmed: ({ id }) => confirmed.push(id),
    onDeleted: () => deleted.count++,
    schedule: (callback, ms) => {
      const timer = { ms, callback, cancelled: false };
      timers.push(timer);
      return () => void (timer.cancelled = true);
    },
  });
  const left = async () => (await store.list()).map(({ id, status, rejection }) => [id, status, rejection]);
  return { store, runner, confirmed, deleted, timers, left };
}

test('classifies results', () => {
  assert.deepEqual(classifyFailure(failure(400)), { type: 'rejected', reason: 'invalid' });
  assert.deepEqual(classifyFailure(failure(409)), { type: 'rejected', reason: 'conflict' });
  assert.deepEqual(classifyFailure(failure(401)), { type: 'unauthorized' });
  assert.deepEqual(classifyFailure(failure(410)), { type: 'deleted' });
  for (const error of [failure(null), failure(500), failure(503), new Error('timeout'), undefined]) {
    assert.equal(classifyFailure(error).type, 'retry');
  }
  assert.deepEqual(classifyFailure(failure(429, 60)), { type: 'retry', afterMs: 60_000 });
});

test('sends oldest first and removes what the API confirms', async () => {
  const { runner, confirmed, left } = await setup(2, 1);
  const api = fakeApi();
  await runner.start(api.send);
  assert.deepEqual(api.requests, [expense(1).id, expense(2).id]);
  assert.deepEqual(confirmed, api.requests);
  assert.deepEqual(await left(), []);
});

test('a lost response is replayed with the same ID', async () => {
  const { runner, left } = await setup(1);
  const api = fakeApi();
  await runner.start(async (sent) => {
    await api.send(sent);
    throw failure(null);
  });
  assert.equal((await left()).length, 1);

  await runner.start(api.send);
  assert.equal(api.rows.size, 1);
  assert.deepEqual(await left(), []);
});

test('a correction after a lost response is rejected as a conflict, never duplicated', async () => {
  const { store, runner, left } = await setup(1);
  const api = fakeApi();
  await runner.start(async (sent) => {
    await api.send(sent);
    throw failure(null);
  });
  await store.correct({ ...expense(1), amountCents: 999 });
  await runner.trigger();
  await runner.start(api.send);

  assert.equal(api.rows.size, 1);
  assert.deepEqual(await left(), [[expense(1).id, 'rejected', 'conflict']]);
  // Rejected expenses are not sent again.
  const requests = api.requests.length;
  await runner.trigger();
  assert.equal(api.requests.length, requests);
});

test('a rejected expense does not block the others', async () => {
  const { runner, left } = await setup(1, 2, 3);
  const api = fakeApi();
  await runner.start(async (sent) => {
    if (sent.id === expense(1).id) throw failure(400);
    return api.send(sent);
  });
  assert.equal(api.rows.size, 2);
  assert.deepEqual(await left(), [[expense(1).id, 'rejected', 'invalid']]);
});

test('401 stops the run and stops using the session', async () => {
  const { runner, timers, left } = await setup(1, 2);
  let requests = 0;
  await runner.start(async () => {
    requests += 1;
    throw failure(401);
  });
  await runner.trigger();
  assert.equal(requests, 1);
  assert.equal(timers.length, 0);
  assert.equal((await left()).length, 2);

  // The next sign-in sends them.
  await runner.start(fakeApi().send);
  assert.deepEqual(await left(), []);
});

test('network and server failures stop the run and retry with a bounded backoff', async () => {
  const { runner, timers, left } = await setup(1, 2);
  const api = fakeApi();
  let online = false;
  let requests = 0;
  await runner.start(async (sent) => {
    requests += 1;
    if (!online) throw failure(requests % 2 ? null : 503);
    return api.send(sent);
  });
  assert.equal(requests, 1);
  assert.equal((await left()).length, 2);

  for (let attempt = 0; attempt < RETRY_DELAYS_MS.length + 1; attempt += 1) {
    timers.at(-1)!.callback();
    await runner.trigger();
  }
  assert.equal(Math.max(...timers.map(({ ms }) => ms)), RETRY_DELAYS_MS.at(-1));
  assert.equal(timers.at(-1)!.ms, RETRY_DELAYS_MS.at(-1));

  online = true;
  runner.reconnect();
  await runner.trigger();
  assert.equal(timers.at(-1)!.cancelled, true);
  assert.deepEqual(await left(), []);
});

test('waits as long as a 429 asks, and does not retry in the background', async () => {
  const { runner, timers } = await setup(1);
  await runner.start(async () => {
    throw failure(429, 90);
  });
  assert.equal(timers[0]!.ms, 90_000);

  runner.setForeground(false);
  assert.equal(timers[0]!.cancelled, true);
  await runner.trigger();
  assert.equal(timers.length, 1);
});

test('concurrent triggers share one runner, which looks again', async () => {
  const { store, runner, left } = await setup(1);
  const api = fakeApi();
  const gate = deferred();
  let active = 0;
  let most = 0;
  const first = runner.start(async (sent) => {
    most = Math.max(most, ++active);
    await gate.promise;
    active -= 1;
    return api.send(sent);
  });
  await store.add(expense(2));
  const others = [runner.trigger(), runner.trigger()];
  gate.resolve();
  await Promise.all([first, ...others]);

  assert.equal(most, 1);
  assert.deepEqual(api.requests, [expense(1).id, expense(2).id]);
  assert.deepEqual(await left(), []);
});

test('an expense being edited is not sent until it is released', async () => {
  const { store, runner, left } = await setup(1, 2);
  const api = fakeApi();
  const hold = runner.hold(expense(1).id);
  assert.equal(hold.waiting, false);
  await runner.start(api.send);
  assert.deepEqual(api.requests, [expense(2).id]);

  await store.correct({ ...expense(1), amountCents: 500 });
  hold.release();
  await runner.trigger();
  assert.equal(api.rows.get(expense(1).id)!.amountCents, 500);
  assert.deepEqual(await left(), []);
});

test('editing an expense being sent waits for its request', async () => {
  const { store, runner } = await setup(1, 2);
  const api = fakeApi();
  const gate = deferred();
  const sending = deferred();
  const run = runner.start(async (sent) => {
    sending.resolve();
    await gate.promise;
    return api.send(sent);
  });
  await sending.promise;

  const hold = runner.hold(expense(1).id);
  assert.equal(hold.waiting, true);
  let ready = false;
  void hold.ready.then(() => (ready = true));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ready, false);

  gate.resolve();
  await hold.ready;
  assert.equal(await store.get(expense(1).id), null);
  hold.release();
  await run;
});

test('a confirmation never removes a newer correction', async () => {
  const { store, runner } = await setup(1);
  const api = fakeApi();
  // Bypasses the edit lock, as a second line of defense.
  await runner.start(async (sent) => {
    const result = await api.send(sent);
    if (sent.amountCents === 100) await store.correct({ ...expense(1), amountCents: 777 });
    return result;
  });
  assert.equal((await store.get(expense(1).id))!.amountCents, 777);
});

test('a run interrupted by closing the app resumes on the next start', async () => {
  const database = nodeDatabase();
  const store = await openPendingStore(database);
  await store.add(expense(1));
  const api = fakeApi();
  const options = { store: async () => store, onChange: () => {}, onConfirmed: () => {}, onDeleted: () => {}, schedule: () => () => {} };

  // The request reaches the API, but the app is closed before the answer, while editing too.
  const before = createSyncRunner(options);
  const sent = deferred();
  void before.start(async (value) => {
    await api.send(value);
    sent.resolve();
    return new Promise<Expense>(() => {});
  });
  await sent.promise;
  before.hold(expense(1).id);

  await createSyncRunner(options).start(api.send);
  assert.equal(api.rows.size, 1);
  assert.deepEqual(await store.list(), []);
});

test('ending the session stops the run, and a new one waits its turn', async () => {
  const { runner, left } = await setup(1, 2);
  const api = fakeApi();
  const gate = deferred();
  const sending = deferred();
  let oldRequests = 0;
  const run = runner.start(async (sent) => {
    oldRequests += 1;
    sending.resolve();
    await gate.promise;
    return api.send(sent);
  });
  await sending.promise;
  runner.stop();
  void runner.start(api.send);
  assert.equal(api.requests.length, 0);
  gate.resolve();
  await run;

  assert.equal(oldRequests, 1);
  assert.deepEqual(api.requests, [expense(1).id, expense(2).id]);
  assert.deepEqual(await left(), []);
});

test('an expense deleted elsewhere leaves the device, and the others are still sent', async () => {
  const { runner, confirmed, deleted, timers, left } = await setup(1, 2);
  const api = fakeApi();
  await runner.start(async (sent) => {
    if (sent.id === expense(1).id) throw failure(410);
    return api.send(sent);
  });
  assert.deepEqual(await left(), []);
  assert.deepEqual(confirmed, [expense(2).id]);
  assert.equal(deleted.count, 1);
  assert.equal(timers.length, 0);
});

test('a deletion answer never removes a newer correction, which is removed by its own', async () => {
  const { store, runner, deleted } = await setup(1);
  const sent: number[] = [];
  await runner.start(async (value) => {
    sent.push(value.amountCents);
    // Bypasses the edit lock, as a second line of defense.
    if (sent.length === 1) await store.correct({ ...expense(1), amountCents: 777 });
    else assert.equal((await store.get(value.id))!.amountCents, 777);
    throw failure(410);
  });
  assert.deepEqual(sent, [100]);
  await runner.trigger();
  assert.deepEqual(sent, [100, 777]);
  assert.deepEqual(await store.list(), []);
  assert.equal(deleted.count, 2);
});

test('an expense being edited is not sent even if it was deleted', async () => {
  const { runner, left } = await setup(1);
  const hold = runner.hold(expense(1).id);
  await runner.start(async () => {
    throw failure(410);
  });
  assert.equal((await left()).length, 1);
  hold.release();
  await runner.trigger();
  assert.deepEqual(await left(), []);
});

test('a conflict is resolved by revising the copy, replacing the saved one, and removing the copy', async () => {
  const { store, runner, left } = await setup(1);
  const api = fakeApi();
  api.rows.set(expense(1).id, saved({ ...expense(1), amountCents: 50, status: 'pending', rejection: null }));
  await runner.start(api.send);
  assert.deepEqual(await left(), [[expense(1).id, 'rejected', 'conflict']]);

  const correction = { ...expense(1), amountCents: 900 };
  assert.equal(await store.revise(correction), true);
  // Still rejected, so a failed or interrupted replacement is not sent on its own.
  const requests = api.requests.length;
  await runner.trigger();
  assert.equal(api.requests.length, requests);
  assert.deepEqual(await left(), [[expense(1).id, 'rejected', 'conflict']]);
  assert.equal((await store.get(expense(1).id))!.amountCents, 900);

  await store.confirm(correction);
  assert.deepEqual(await left(), []);
});

test('sends the category, and keeps a category changed during the request', async () => {
  const { store, runner, left } = await setup();
  await store.add({ ...expense(1), categoryId: 'food' });
  const api = fakeApi();
  const gate = deferred();
  const sent: (string | null | undefined)[] = [];
  const run = runner.start(async (pending) => {
    sent.push(pending.categoryId);
    if (sent.length === 1) await gate.promise;
    return api.send(pending);
  });
  while (sent.length === 0) await new Promise((resolve) => setImmediate(resolve));
  await store.correct({ ...expense(1), categoryId: null });
  gate.resolve();
  await run;

  // The first answer leaves the correction on the device.
  assert.deepEqual(sent, ['food']);
  assert.deepEqual(await left(), [[expense(1).id, 'pending', null]]);
  assert.equal((await store.get(expense(1).id))!.categoryId, null);
});

test('sends the currency, and keeps a currency changed during the request', async () => {
  const { store, runner, left } = await setup();
  await store.add({ ...expense(1), currency: 'USD' });
  const api = fakeApi();
  const gate = deferred();
  const sent: string[] = [];
  const run = runner.start(async (pending) => {
    sent.push(pending.currency);
    if (sent.length === 1) await gate.promise;
    return api.send(pending);
  });
  while (sent.length === 0) await new Promise((resolve) => setImmediate(resolve));
  await store.correct(expense(1));
  gate.resolve();
  await run;

  // The first answer leaves the correction on the device.
  assert.deepEqual(sent, ['USD']);
  assert.deepEqual(await left(), [[expense(1).id, 'pending', null]]);
  assert.equal((await store.get(expense(1).id))!.currency, 'PEN');
});
