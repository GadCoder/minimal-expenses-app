import type { SessionResponse, SignInRequest, SignInResponse } from '@expenses/contracts';
import type { FastifyPluginAsync } from 'fastify';

import { cookieOptions, SESSION_COOKIE } from './cookie.js';
import { MAX_PASSWORD_LENGTH, verifyPassword } from './password.js';
import type { SessionStore } from './sessions.js';

type AccessOptions = {
  sessions: SessionStore;
  ownerPasswordHash: string;
  cookieSecure: boolean;
};

const signInBody = {
  type: 'object',
  required: ['password', 'client'],
  additionalProperties: false,
  properties: {
    password: { type: 'string', minLength: 1, maxLength: MAX_PASSWORD_LENGTH },
    client: { type: 'string', enum: ['web', 'android'] },
  },
} as const;

export const accessRoutes: FastifyPluginAsync<AccessOptions> = async (
  app,
  { sessions, ownerPasswordHash, cookieSecure },
) => {
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.post<{ Body: SignInRequest }>(
    '/session',
    {
      bodyLimit: 8 * 1024,
      schema: { body: signInBody },
      config: {
        public: true,
        rateLimit: { max: 10, timeWindow: 15 * 60 * 1000 },
      },
    },
    async (request, reply) => {
      const { password, client } = request.body;
      if (!(await verifyPassword(password, ownerPasswordHash))) {
        return reply.code(401).send({ message: 'Incorrect password' });
      }

      await sessions.deleteExpired();
      const { token, expiresAt } = await sessions.create(client);
      const response: SignInResponse = { expiresAt: expiresAt.toISOString() };
      if (client === 'android') return { ...response, token };

      reply.setCookie(SESSION_COOKIE, token, cookieOptions(cookieSecure));
      return response;
    },
  );

  app.get<{ Reply: SessionResponse }>('/session', async (request) => ({
    expiresAt: request.session!.expiresAt.toISOString(),
  }));

  app.delete('/session', async (request, reply) => {
    await sessions.revoke(request.session!.tokenHash);
    reply.clearCookie(SESSION_COOKIE, cookieOptions(cookieSecure));
    return reply.code(204).send();
  });
};
