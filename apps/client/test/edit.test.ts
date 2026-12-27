/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describeDeleteFailure, describeSaveFailure, isUnchanged } from '../src/features/expenses/failures';
import { createRequestTracker } from '../src/features/expenses/requestTracker';

const values = { amountCents: 100, currency: 'PEN' as const, description: 'Café', spentOn: '2026-12-26' };

test('notices any changed field', () => {
  assert.equal(isUnchanged(values, { ...values }), true);
  for (const change of [{ amountCents: 101 }, { currency: 'USD' as const }, { description: 'Té' }, { spentOn: '2027-01-26' }]) {
    assert.equal(isUnchanged(values, { ...values, ...change }), false);
  }
});

test('says when a connection is needed', () => {
  assert.match(describeSaveFailure(null), /necesita conexión/);
  assert.match(describeDeleteFailure(null), /necesita conexión/);
  assert.match(describeSaveFailure(500), /El servidor no pudo/);
  assert.match(describeSaveFailure(400), /rechazó/);
  assert.match(describeDeleteFailure(503), /no pudo eliminar/);
});

test('ignores responses older than a newer request or a change', () => {
  const tracker = createRequestTracker();
  const first = tracker.start('2026-12');
  const other = tracker.start('2027-01');
  const second = tracker.start('2026-12');
  assert.deepEqual([first(), second(), other()], [false, true, true]);

  // An edit or deletion happened: nothing already in flight may be applied.
  tracker.outdateAll();
  assert.deepEqual([second(), other()], [false, false]);
  assert.equal(tracker.has('2027-01'), true);
  assert.equal(tracker.has('2027-02'), false);
  assert.equal(tracker.start('2026-12')(), true);
});
