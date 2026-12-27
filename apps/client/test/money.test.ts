/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatAmount, parseAmount } from '../src/features/expenses/money';

test('parses a point or a comma into cents', () => {
  const amounts: [string, number][] = [
    ['12.50', 1250],
    ['12,50', 1250],
    [' 12,5 ', 1250],
    ['12', 1200],
    ['007', 700],
    ['0.01', 1],
    // Floating point would give 114.99999999999999.
    ['1.15', 115],
    ['999999.99', 99_999_999],
  ];
  for (const [input, cents] of amounts) assert.deepEqual(parseAmount(input, 'PEN'), { cents }, input);
});

test('rejects what is missing, ambiguous, or out of range', () => {
  const invalid = [
    '', '  ', '0', '0,00', '-1', '+1', '1e3', 'abc', 'S/ 5', '12.', '.50', '12.505',
    '1,248', '1,248.50', '1.248,50', '1 248', '1000000', '9'.repeat(400),
  ];
  for (const input of invalid) assert.ok('error' in parseAmount(input, 'USD'), input);
});

test('formats cents with thousands separators', () => {
  const amounts: [number, string][] = [
    [0, '0.00'],
    [5, '0.05'],
    [124_850, '1,248.50'],
    [100_000, '1,000.00'],
    [99_999_999, '999,999.99'],
    [1_234_567_890, '12,345,678.90'],
  ];
  for (const [cents, text] of amounts) {
    assert.equal(formatAmount(cents, 'PEN'), `S/\u00a0${text}`);
    assert.equal(formatAmount(cents, 'USD'), `US$\u00a0${text}`);
  }
});

test('names the currency in the limit, which is the same for both', () => {
  assert.deepEqual(parseAmount('1000000', 'PEN'), { error: 'El máximo es S/\u00a0999,999.99.' });
  assert.deepEqual(parseAmount('1000000', 'USD'), { error: 'El máximo es US$\u00a0999,999.99.' });
  assert.deepEqual(parseAmount('999999.99', 'USD'), { cents: 99_999_999 });
});
