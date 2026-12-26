import type { CookieSerializeOptions } from '@fastify/cookie';

import { SESSION_DAYS } from './sessions.js';

export const SESSION_COOKIE = 'session';

export function cookieOptions(secure: boolean): CookieSerializeOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    secure,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}
