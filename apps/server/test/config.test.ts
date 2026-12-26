import assert from 'node:assert/strict';
import { before, test } from 'node:test';

import { loadConfig } from '../src/config.js';
import { hashPassword, parsePasswordHash, verifyPassword } from '../src/modules/access/password.js';

let hash: string;
before(async () => {
  hash = await hashPassword('correct horse battery');
});

const env = (extra: NodeJS.ProcessEnv = {}) => ({
  DATABASE_URL: 'postgresql://localhost/expenses',
  OWNER_PASSWORD_HASH: hash,
  ...extra,
});

test('hashes are salted, verifiable, and safe in env files', async () => {
  assert.doesNotMatch(hash, /[$#\s'"]/);
  assert.notEqual(await hashPassword('correct horse battery'), hash);
  assert.equal(await verifyPassword('correct horse battery', hash), true);
  assert.equal(await verifyPassword('correct horse batterz', hash), false);
  assert.equal(parsePasswordHash('plain text'), null);
});

test('has safe defaults', () => {
  const config = loadConfig(env());
  assert.equal(config.cookieSecure, true);
  assert.equal(config.trustProxy, false);
});

test('accepts explicit settings', () => {
  const config = loadConfig(env({ COOKIE_SECURE: 'false', TRUST_PROXY: 'uniquelocal,10.0.0.0/8' }));
  assert.equal(config.cookieSecure, false);
  assert.equal(config.trustProxy, 'uniquelocal,10.0.0.0/8');
});

test('rejects missing or invalid values', () => {
  const invalid: [NodeJS.ProcessEnv, RegExp][] = [
    [{ DATABASE_URL: '' }, /DATABASE_URL/],
    [{ OWNER_PASSWORD_HASH: '' }, /OWNER_PASSWORD_HASH/],
    [{ OWNER_PASSWORD_HASH: 'password' }, /OWNER_PASSWORD_HASH/],
    [{ API_PORT: 'abc' }, /API_PORT/],
    [{ COOKIE_SECURE: 'no' }, /COOKIE_SECURE/],
    [{ TRUST_PROXY: '1' }, /TRUST_PROXY/],
    [{ TRUST_PROXY: '10.0.0.0/99' }, /TRUST_PROXY/],
  ];
  for (const [extra, message] of invalid) {
    assert.throws(() => loadConfig(env(extra)), message);
  }
});
