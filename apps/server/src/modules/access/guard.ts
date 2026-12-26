import type { onRequestAsyncHookHandler } from 'fastify';

import { cookieOptions, SESSION_COOKIE } from './cookie.js';
import type { Session, SessionStore } from './sessions.js';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Routes require a session unless they set this. */
    public?: boolean;
  }
  interface FastifyRequest {
    session: Session | null;
  }
}

export function requireSession(sessions: SessionStore, cookieSecure: boolean): onRequestAsyncHookHandler {
  return async (request, reply) => {
    // Unknown routes have no config, so they need a session too.
    if (request.routeOptions.config?.public === true) return;

    const bearer = /^Bearer (.+)$/i.exec(request.headers.authorization ?? '')?.[1];
    const token = bearer ?? request.cookies[SESSION_COOKIE];
    const session = token ? await sessions.use(token) : null;
    if (!token || !session) {
      return reply.code(401).send({ message: 'Authentication required' });
    }

    request.session = session;
    if (session.renewed && !bearer) {
      reply.setCookie(SESSION_COOKIE, token, cookieOptions(cookieSecure));
    }
  };
}
