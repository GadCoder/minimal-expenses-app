import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

import type { FastifyInstance, InjectOptions } from 'fastify';
import type pg from 'pg';

import { buildApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { hashPassword } from '../src/modules/access/password.js';
import { createTestDatabase } from './support.js';

const PASSWORD = 'correct horse battery';
const URL = '/api/v1/session';
const DAY = 24 * 60 * 60 * 1000;

let database: pg.Pool;
let config: AppConfig;
let app: FastifyInstance;
const apps: FastifyInstance[] = [];

async function createApp(overrides: Partial<AppConfig> = {}) {
  const instance = await buildApp({ database, config: { ...config, ...overrides } });
  apps.push(instance);
  return instance;
}

const signIn = (client: 'web' | 'android', password = PASSWORD, target = app) =>
  target.inject({ method: 'POST', url: URL, payload: { password, client } });

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

async function androidToken(target = app): Promise<string> {
  const response = await signIn('android', PASSWORD, target);
  assert.equal(response.statusCode, 200);
  return response.json().token;
}

async function webCookie() {
  const response = await signIn('web');
  assert.equal(response.statusCode, 200);
  return { session: response.cookies[0]!.value };
}

const countSessions = async () =>
  Number((await database.query('SELECT count(*) FROM sessions')).rows[0].count);

before(async () => {
  database = await createTestDatabase();
  config = { ownerPasswordHash: await hashPassword(PASSWORD), cookieSecure: true, trustProxy: false };
});

beforeEach(async () => {
  await database.query('TRUNCATE sessions');
  // A new app per test starts with an empty rate limit.
  app = await createApp();
});

after(async () => {
  await Promise.all(apps.map((instance) => instance.close()));
  await database.end();
});

describe('sign-in', () => {
  test('rejects a wrong password without creating a session', async () => {
    const response = await signIn('web', 'not the password');
    assert.equal(response.statusCode, 401);
    assert.equal(response.headers['set-cookie'], undefined);
    assert.equal(await countSessions(), 0);
  });

  test('gives the web only a protected cookie', async () => {
    const response = await signIn('web');
    assert.equal(response.statusCode, 200);
    assert.deepEqual(Object.keys(response.json()), ['expiresAt']);
    assert.equal(response.headers['cache-control'], 'no-store');

    const [cookie] = response.cookies;
    assert.equal(cookie!.name, 'session');
    assert.equal(cookie!.httpOnly, true);
    assert.equal(cookie!.secure, true);
    assert.equal(cookie!.sameSite, 'Strict');
    assert.equal(cookie!.path, '/');
    assert.equal(cookie!.maxAge, 90 * 24 * 60 * 60);
    assert.ok(!response.body.includes(cookie!.value));

    const current = await app.inject({ url: URL, cookies: { session: cookie!.value } });
    assert.equal(current.statusCode, 200);
    const expiresIn = Date.parse(current.json().expiresAt) - Date.now();
    assert.ok(expiresIn > 89.9 * DAY && expiresIn <= 90.1 * DAY);
  });

  test('can turn off the Secure attribute for local HTTP', async () => {
    const response = await signIn('web', PASSWORD, await createApp({ cookieSecure: false }));
    assert.equal(response.cookies[0]!.secure, undefined);
    assert.equal(response.cookies[0]!.httpOnly, true);
  });

  test('gives Android a bearer token and no cookie', async () => {
    const response = await signIn('android');
    assert.equal(response.headers['set-cookie'], undefined);
    const { token } = response.json();
    assert.equal(Buffer.from(token, 'base64url').length, 32);

    const current = await app.inject({ url: URL, headers: bearer(token) });
    assert.equal(current.statusCode, 200);
    assert.equal(current.headers['set-cookie'], undefined);

    const { rows } = await database.query('SELECT token_hash FROM sessions');
    assert.notDeepEqual(rows[0].token_hash, Buffer.from(token, 'base64url'));
    assert.notEqual(rows[0].token_hash.toString(), token);
  });

  test('validates the body', async () => {
    const invalid: InjectOptions[] = [
      { payload: { password: PASSWORD } },
      { payload: { password: PASSWORD, client: 'ios' } },
      { payload: { password: '', client: 'web' } },
      { payload: { password: 'a'.repeat(1025), client: 'web' } },
      { payload: `password=${PASSWORD}&client=web`, headers: { 'content-type': 'text/plain' } },
    ];
    for (const request of invalid) {
      const response = await app.inject({ method: 'POST', url: URL, ...request });
      assert.equal(response.statusCode, 400);
    }
    assert.equal(await countSessions(), 0);
  });

  test('limits attempts per address', async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      assert.equal((await signIn('web', 'wrong password')).statusCode, 401);
    }
    const blocked = await signIn('web');
    assert.equal(blocked.statusCode, 429);
    const retryAfter = Number(blocked.headers['retry-after']);
    assert.ok(retryAfter > 0 && retryAfter <= 15 * 60);

    // The header is ignored unless a proxy is trusted.
    const spoofed = await app.inject({
      method: 'POST',
      url: URL,
      headers: { 'x-forwarded-for': '203.0.113.9' },
      payload: { password: PASSWORD, client: 'web' },
    });
    assert.equal(spoofed.statusCode, 429);
    const other = await app.inject({
      method: 'POST',
      url: URL,
      remoteAddress: '198.51.100.7',
      payload: { password: PASSWORD, client: 'web' },
    });
    assert.equal(other.statusCode, 200);
    // Only sign-in is limited.
    assert.equal((await app.inject({ url: '/api/v1/health' })).statusCode, 200);
  });

  test('uses the forwarded address behind a trusted proxy', async () => {
    const proxied = await createApp({ trustProxy: 'loopback' });
    const attempt = (address: string) =>
      proxied.inject({
        method: 'POST',
        url: URL,
        headers: { 'x-forwarded-for': address },
        payload: { password: 'wrong password', client: 'web' },
      });
    for (let index = 0; index < 10; index += 1) await attempt('203.0.113.1');
    assert.equal((await attempt('203.0.113.1')).statusCode, 429);
    assert.equal((await attempt('203.0.113.2')).statusCode, 401);
  });

  test('deletes expired sessions', async () => {
    await androidToken();
    await database.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    await androidToken();
    assert.equal(await countSessions(), 1);
  });

  test('keeps secrets out of the logs', async () => {
    let logs = '';
    const logged = await buildApp({
      database,
      config,
      logger: { level: 'trace', stream: { write: (line: string) => void (logs += line) } },
    });
    apps.push(logged);

    const token = await androidToken(logged);
    const cookie = (await signIn('web', PASSWORD, logged)).cookies[0]!.value;
    await logged.inject({ url: URL, headers: bearer(token) });
    await logged.inject({ url: URL, cookies: { session: cookie } });
    await logged.inject({
      method: 'POST',
      url: URL,
      headers: { 'content-type': 'application/json' },
      payload: `"${PASSWORD}`,
    });
    await logged.inject({
      method: 'POST',
      url: URL,
      headers: { 'content-type': 'application/json' },
      payload: PASSWORD,
    });

    assert.match(logs, /request completed/);
    for (const secret of [PASSWORD, PASSWORD.slice(0, 7), token, cookie]) {
      assert.ok(!logs.includes(secret));
    }
  });
});

describe('protection', () => {
  test('rejects requests without a valid session', async () => {
    for (const headers of [{}, bearer('unknown'), { cookie: 'session=unknown' }, { authorization: 'Basic eDp5' }]) {
      for (const method of ['GET', 'DELETE'] as const) {
        const response = await app.inject({ method, url: URL, headers });
        assert.equal(response.statusCode, 401);
      }
    }
  });

  test('protects a newly registered route by default', async () => {
    let handled = 0;
    app.get('/api/v1/example', async () => ({ handled: (handled += 1) }));
    app.register(async (plugin) => {
      plugin.post('/example', async () => ({ handled: (handled += 1) }));
    }, { prefix: '/api/v1/nested' });

    assert.equal((await app.inject({ url: '/api/v1/example' })).statusCode, 401);
    assert.equal((await app.inject({ method: 'HEAD', url: '/api/v1/example' })).statusCode, 401);
    assert.equal((await app.inject({ method: 'POST', url: '/api/v1/nested/example' })).statusCode, 401);
    assert.equal(handled, 0);

    const token = await androidToken();
    const allowed = await app.inject({ url: '/api/v1/example', headers: bearer(token) });
    assert.equal(allowed.statusCode, 200);
    assert.equal(handled, 1);
  });

  test('does not reveal or crash on unknown routes', async () => {
    for (const url of ['/', '/api/v1/unknown', '/api/v1/session/', '/api/v1/%E0%A4%A']) {
      const response = await app.inject({ url });
      assert.ok([400, 401].includes(response.statusCode), `${url}: ${response.statusCode}`);
    }
    const token = await androidToken();
    const missing = await app.inject({ url: '/api/v1/unknown', headers: bearer(token) });
    assert.equal(missing.statusCode, 404);
  });

  test('leaves health public', async () => {
    assert.deepEqual((await app.inject({ url: '/api/v1/health' })).json(), { status: 'ok' });
  });
});

describe('session lifetime', () => {
  test('sign-out revokes only the current session and clears the cookie', async () => {
    const cookies = await webCookie();
    const token = await androidToken();

    const signOut = await app.inject({ method: 'DELETE', url: URL, cookies });
    assert.equal(signOut.statusCode, 204);
    assert.equal(signOut.cookies[0]!.value, '');
    assert.equal(signOut.cookies[0]!.expires!.getTime(), 0);

    assert.equal((await app.inject({ url: URL, cookies })).statusCode, 401);
    assert.equal((await app.inject({ url: URL, headers: bearer(token) })).statusCode, 200);

    await app.inject({ method: 'DELETE', url: URL, headers: bearer(token) });
    assert.equal((await app.inject({ url: URL, headers: bearer(token) })).statusCode, 401);
  });

  test('rejects an expired session', async () => {
    const token = await androidToken();
    await database.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    assert.equal((await app.inject({ url: URL, headers: bearer(token) })).statusCode, 401);
  });

  test('renews with use, at most once a day, and refreshes the cookie', async () => {
    const cookies = await webCookie();
    const age = (renewed: string) =>
      database.query(
        `UPDATE sessions SET renewed_at = now() - $1::interval, expires_at = now() + interval '10 days'`,
        [renewed],
      );
    const expiresIn = (value: string) => (Date.parse(value) - Date.now()) / DAY;

    await age('23 hours');
    const recent = await app.inject({ url: URL, cookies });
    assert.equal(recent.headers['set-cookie'], undefined);
    assert.ok(expiresIn(recent.json().expiresAt) < 11);

    await age('25 hours');
    const renewed = await app.inject({ url: URL, cookies });
    assert.ok(expiresIn(renewed.json().expiresAt) > 89.9);
    assert.equal(renewed.cookies[0]!.value, cookies.session);
    assert.equal(renewed.cookies[0]!.maxAge, 90 * 24 * 60 * 60);
    assert.equal((await app.inject({ url: URL, cookies })).headers['set-cookie'], undefined);

    // Signing out on a day that renews must still clear the cookie.
    await age('25 hours');
    const signOut = await app.inject({ method: 'DELETE', url: URL, cookies });
    assert.equal(signOut.cookies.length, 1);
    assert.equal(signOut.cookies[0]!.value, '');
  });

  test('a password change invalidates every session', async () => {
    const cookies = await webCookie();
    const token = await androidToken();
    // Even the same password gets a new hash, and with it a new fingerprint.
    const changed = await createApp({ ownerPasswordHash: await hashPassword(PASSWORD) });

    assert.equal((await changed.inject({ url: URL, cookies })).statusCode, 401);
    assert.equal((await changed.inject({ url: URL, headers: bearer(token) })).statusCode, 401);
    assert.equal((await app.inject({ url: URL, headers: bearer(token) })).statusCode, 200);
  });

  test('a database failure is not reported as signed out', async () => {
    const token = await androidToken();
    const broken = await buildApp({
      database: { query: async () => { throw new Error('database down'); } } as unknown as pg.Pool,
      config,
    });
    apps.push(broken);
    const response = await broken.inject({ url: URL, headers: bearer(token) });
    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.json(), { message: 'Internal server error' });
  });
});
