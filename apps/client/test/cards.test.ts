/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Card, Expense, MonthExpensesResponse } from '@expenses/contracts';

import {
  cardValues,
  describeCardRemoveFailure,
  describeCardSaveFailure,
  isSameCard,
  onlyDigits,
  readCard,
} from '../src/features/cards/cardForm';
import { cardLabel, cardSpokenLabel, DIRECT_PAYMENT, paymentOptions, rowCard } from '../src/features/cards/options';
import { shortDate } from '../src/features/expenses/dates';
import { isUnchanged } from '../src/features/expenses/failures';
import { monthView, savedCopies } from '../src/features/expenses/monthView';
import { createKeptList, type KeptState, withDeleted, withItem } from '../src/features/keptList';
import { openPendingStore } from '../src/offline/store';
import { createSyncRunner } from '../src/offline/sync';
import { nodeDatabase } from './support';

const card = (id: string, name: string, overrides: Partial<Card> = {}): Card => ({
  id,
  name,
  brand: 'visa',
  lastFour: null,
  closingDay: 20,
  paymentDay: 5,
  deleted: false,
  ...overrides,
});
const bcp = card('bcp', 'BCP', { lastFour: '4821' });
const amex = card('amex', 'Interbank', { brand: 'amex' });
const old = card('old', 'Vieja', { brand: 'other', lastFour: '0042', deleted: true });
const all = [bcp, amex, old];
const nbsp = '\u00a0';

test('names cards with their digits, and says brand and digits', () => {
  assert.equal(cardLabel(bcp), `BCP ··${nbsp}4821`);
  assert.equal(cardLabel(amex), 'Interbank');
  assert.equal(cardSpokenLabel(bcp), 'BCP, Visa, terminada en 4821');
  assert.equal(cardSpokenLabel(amex), 'Interbank, American Express');
  assert.equal(cardSpokenLabel(old), 'Vieja, otra marca, terminada en 0042');
});

test('shows the digits, or else the name, in a row of the month', () => {
  assert.equal(rowCard(all, 'bcp').label, `··${nbsp}4821`);
  assert.equal(rowCard(all, 'amex').label, 'Interbank');
  assert.equal(rowCard(all, 'old').brand, 'other');
  for (const cards of [null, all]) assert.deepEqual(rowCard(cards, 'new'), { brand: null, label: 'Tarjeta', spokenLabel: 'tarjeta' });
});

test('offers a direct payment first, the active cards, and the own one even if deleted or unknown', () => {
  const labels = (...args: Parameters<typeof paymentOptions>) => paymentOptions(...args).map(({ label }) => label);
  assert.deepEqual(labels(all, null, null), [DIRECT_PAYMENT, `BCP ··${nbsp}4821`, 'Interbank']);
  // Still offered after choosing another one, so the change can be undone.
  assert.deepEqual(labels(all, 'old', null).at(-1), `Vieja ··${nbsp}0042 (eliminada)`);
  // Without cards there is a single option, and the form shows no choice.
  for (const cards of [null, [], [old]]) assert.deepEqual(labels(cards, null, null), [DIRECT_PAYMENT]);
  // An unknown card is never lost.
  assert.deepEqual(labels(null, 'x', 'x'), [DIRECT_PAYMENT, 'Tarjeta actual']);
  assert.deepEqual(labels(null, 'x', null), [DIRECT_PAYMENT, 'Tarjeta actual']);
  assert.equal(paymentOptions(all, null, null)[0]!.brand, undefined);
  assert.equal(paymentOptions(all, null, null)[1]!.spokenLabel, 'BCP, Visa, terminada en 4821');
});

test('reads the card form, and says what is wrong', () => {
  const valid = { name: '  BCP ', brand: 'visa' as const, lastFour: '0042', closingDay: '1', paymentDay: '31' };
  assert.deepEqual(readCard(valid), { fields: { name: 'BCP', brand: 'visa', lastFour: '0042', closingDay: 1, paymentDay: 31 } });
  assert.deepEqual(readCard({ ...valid, lastFour: '' }), {
    fields: { name: 'BCP', brand: 'visa', lastFour: null, closingDay: 1, paymentDay: 31 },
  });
  const empty = readCard(cardValues());
  assert.ok('errors' in empty);
  assert.deepEqual(Object.entries(empty.errors).filter(([, error]) => error).map(([field]) => field), [
    'name',
    'brand',
    'closingDay',
    'paymentDay',
  ]);
  for (const change of [{ lastFour: '42' }, { closingDay: '0' }, { paymentDay: '32' }, { name: 'a'.repeat(41) }]) {
    assert.ok('errors' in readCard({ ...valid, ...change }), JSON.stringify(change));
  }
  assert.equal(onlyDigits('4111 1111-1111 1111', 4), '4111');
  assert.equal(onlyDigits('a1,.2', 2), '12');

  const read = readCard(cardValues(bcp));
  assert.ok('fields' in read);
  assert.equal(isSameCard(bcp, read.fields), true);
  assert.equal(isSameCard(bcp, { ...read.fields, paymentDay: 6 }), false);
});

test('explains failures of card changes', () => {
  assert.match(describeCardSaveFailure(null), /necesita conexión/);
  assert.match(describeCardSaveFailure(404), /se eliminó/);
  assert.match(describeCardSaveFailure(409), /Revisa la lista/);
  assert.match(describeCardSaveFailure(400), /rechazó/);
  assert.match(describeCardSaveFailure(500), /no pudo guardar/);
  assert.match(describeCardRemoveFailure(null), /necesita conexión/);
});

test('writes payment days, with the year when it differs from the purchase', () => {
  assert.equal(shortDate('2027-02-05', '2027-01-18'), '5 feb');
  assert.equal(shortDate('2027-01-05', '2026-12-18'), '5 ene 2027');
  assert.equal(shortDate('10000-01-05', '9999-12-31'), '5 ene 10000');
});

const values = { amountCents: 100, currency: 'PEN' as const, description: 'Café', spentOn: '2026-12-26', categoryId: null };

test('notices a change of only the card', () => {
  assert.equal(isUnchanged({ ...values, cardId: 'a' }, { ...values, cardId: 'a' }), true);
  assert.equal(isUnchanged({ ...values, cardId: null }, values), true);
  for (const [saved, next] of [['a', 'b'], ['a', null], [null, 'a']] as const) {
    assert.equal(isUnchanged({ ...values, cardId: saved }, { ...values, cardId: next }), false);
  }
});

const synced: Expense = {
  ...values,
  id: 'e',
  cardId: 'bcp',
  paymentMethod: 'card',
  paymentDate: '2027-01-05',
  createdAt: '2026-12-26T10:00:00.000Z',
};
const data: MonthExpensesResponse = { month: '2026-12', totalCents: 100, totals: { PEN: 100, USD: 0 }, expenses: [synced] };

test('keeps a copy whose card differs from the saved one, and no payment date for local rows', () => {
  const copy = { ...values, id: 'e', cardId: 'bcp', createdAt: synced.createdAt, status: 'rejected' as const, rejection: 'conflict' as const };
  assert.deepEqual(savedCopies(data, [copy]), [copy]);
  assert.deepEqual(savedCopies(data, [{ ...copy, cardId: null }]), []);
  assert.deepEqual(savedCopies(data, [{ ...copy, cardId: 'amex' }]), []);

  const view = monthView('2026-12', data, [{ ...copy, id: 'local', status: 'pending', rejection: null }]);
  const rows = view.days.flatMap((day) => day.rows);
  assert.deepEqual(
    rows.map((row) => [row.id, row.cardId, row.paymentDate]),
    [['local', 'bcp', undefined], ['e', 'bcp', '2027-01-05']],
  );
  // A card purchase counts in its month like any other.
  assert.deepEqual(view.totals, [{ currency: 'PEN', cents: 100 }]);
});

test('keeps deleted cards, offline too', async () => {
  const database = nodeDatabase();
  const store = await openPendingStore(database);
  let state!: KeptState<Card>;
  let online = true;
  const list = () =>
    createKeptList<Card>({
      download: async () => {
        if (!online) throw new Error('offline');
        return [bcp, amex];
      },
      cache: { read: () => store.readCards(), write: (cards) => store.saveCards(cards) },
      onChange: (next) => (state = next),
    });

  const first = list();
  await first.reload();
  await first.change(async () => undefined, (cards) => withDeleted(cards, 'bcp'));
  await first.change(async () => old, withItem);
  await new Promise((resolve) => setImmediate(resolve));

  // After a restart without a connection.
  online = false;
  const second = list();
  await second.restore();
  await second.reload();
  assert.equal(state.failed, true);
  assert.deepEqual(paymentOptions(state.items, null, null).map(({ id }) => id), [null, 'bcp', 'amex']);
  assert.deepEqual(await store.readCards(), [bcp, amex]);
});

test('sends the card, and keeps a card changed during the request', async () => {
  const store = await openPendingStore(nodeDatabase());
  const pending = { ...values, id: 'e', cardId: 'bcp' as string | null, createdAt: synced.createdAt };
  await store.add(pending);
  const sent: (string | null | undefined)[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const runner = createSyncRunner({
    store: async () => store,
    onChange: () => {},
    onConfirmed: () => {},
    onDeleted: () => {},
    schedule: () => () => {},
  });
  const run = runner.start(async (expense) => {
    sent.push(expense.cardId);
    if (sent.length === 1) await gate;
    return synced;
  });
  while (sent.length === 0) await new Promise((resolve) => setImmediate(resolve));
  await store.correct({ ...pending, cardId: null });
  release();
  await run;

  // The first answer leaves the correction on the device.
  assert.deepEqual(sent, ['bcp']);
  assert.equal((await store.get('e'))!.cardId, null);
  await runner.trigger();
  assert.deepEqual(sent, ['bcp', null]);
  assert.equal(await store.get('e'), null);
});
