import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyServerOptions } from 'fastify';
import type { Pool } from 'pg';

import type { AppConfig } from './config.js';
import { requireSession } from './modules/access/guard.js';
import { accessRoutes } from './modules/access/routes.js';
import { createSessionStore } from './modules/access/sessions.js';
import { cardRoutes } from './modules/cards/routes.js';
import { createCardStore } from './modules/cards/store.js';
import { categoryRoutes } from './modules/categories/routes.js';
import { createCategoryStore } from './modules/categories/store.js';
import { expenseRoutes } from './modules/expenses/routes.js';
import { createExpenseStore } from './modules/expenses/store.js';
import { healthRoutes } from './modules/health/routes.js';

type AppOptions = {
  database: Pool;
  config: AppConfig;
  logger?: FastifyServerOptions['logger'];
};

export async function buildApp({ database, config, logger = false }: AppOptions) {
  const app = Fastify({ logger, trustProxy: config.trustProxy });
  const sessions = createSessionStore(database, config.ownerPasswordHash);
  const { ownerPasswordHash, cookieSecure } = config;

  app.setErrorHandler<FastifyError>((error, request, reply) => {
    const { statusCode = 500 } = error;
    if (statusCode >= 400 && statusCode < 500) {
      // Parser messages can quote the request body, so only the code is logged.
      request.log.info({ statusCode, code: error.code }, 'Request rejected');
      return reply.code(statusCode).send({ message: statusCode === 429 ? 'Too many attempts' : 'Invalid request' });
    }
    request.log.error({ err: error }, 'Request failed');
    return reply.code(500).send({ message: 'Internal server error' });
  });

  // Plugins are awaited so their hooks and route listeners apply to everything below.
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  app.decorateRequest('session', null);
  app.addHook('onRequest', requireSession(sessions, cookieSecure));

  await app.register(healthRoutes, { database, prefix: '/api/v1' });
  await app.register(accessRoutes, { sessions, ownerPasswordHash, cookieSecure, prefix: '/api/v1' });

  const categories = createCategoryStore(database);
  await app.register(categoryRoutes, { categories, prefix: '/api/v1' });
  const cards = createCardStore(database);
  await app.register(cardRoutes, { cards, prefix: '/api/v1' });
  await app.register(expenseRoutes, { expenses: createExpenseStore(database), categories, cards, prefix: '/api/v1' });

  return app;
}
