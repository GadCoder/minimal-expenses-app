import { isIP } from 'node:net';

import { parsePasswordHash } from './modules/access/password.js';

export type AppConfig = {
  ownerPasswordHash: string;
  cookieSecure: boolean;
  trustProxy: boolean | string;
};

export type ServerConfig = AppConfig & {
  databaseUrl: string;
  host: string;
  port: number;
};

export function loadConfig(env: NodeJS.ProcessEnv): ServerConfig {
  const { DATABASE_URL, OWNER_PASSWORD_HASH, API_HOST = '127.0.0.1', API_PORT = '3000' } = env;

  if (!DATABASE_URL) {
    throw new Error('Set DATABASE_URL before starting the API.');
  }
  const port = Number(API_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer between 1 and 65535.');
  }
  if (!OWNER_PASSWORD_HASH) {
    throw new Error('Set OWNER_PASSWORD_HASH. Generate it with `pnpm run auth:hash-password`.');
  }
  if (!parsePasswordHash(OWNER_PASSWORD_HASH)) {
    throw new Error(
      'OWNER_PASSWORD_HASH is not a valid password hash. Generate it with `pnpm run auth:hash-password`.',
    );
  }

  return {
    databaseUrl: DATABASE_URL,
    host: API_HOST,
    port,
    ownerPasswordHash: OWNER_PASSWORD_HASH,
    cookieSecure: parseBoolean('COOKIE_SECURE', env.COOKIE_SECURE, true),
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
  };
}

function parseBoolean(name: string, value: string | undefined, fallback: boolean): boolean {
  if (!value) return fallback;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${name} must be "true" or "false".`);
}

// Fastify does not accept a hop count, so only booleans and trusted addresses are allowed.
function parseTrustProxy(value: string | undefined): boolean | string {
  if (!value || value === 'false') return false;
  if (value === 'true') return true;

  const ranges = ['loopback', 'linklocal', 'uniquelocal'];
  const valid = value.split(',').every((entry) => {
    const [address = '', prefix, ...rest] = entry.trim().split('/');
    if (prefix === undefined) return ranges.includes(address) || isIP(address) !== 0;
    const bits = isIP(address) === 4 ? 32 : isIP(address) === 6 ? 128 : 0;
    return rest.length === 0 && /^\d+$/.test(prefix) && Number(prefix) >= 1 && Number(prefix) <= bits;
  });
  if (!valid) {
    throw new Error(
      'TRUST_PROXY must be "true", "false", or a comma-separated list of IP addresses, CIDR ranges, "loopback", "linklocal", or "uniquelocal".',
    );
  }
  return value;
}
