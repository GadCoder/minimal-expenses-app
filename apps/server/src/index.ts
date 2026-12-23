import Fastify from 'fastify';
import pg from 'pg';

import { healthRoutes } from './modules/health/routes.js';

const { DATABASE_URL, API_HOST = '127.0.0.1', API_PORT = '3000' } = process.env;
const port = Number(API_PORT);
if (!DATABASE_URL) {
  throw new Error('Set DATABASE_URL before starting the API.');
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('API_PORT must be an integer between 1 and 65535.');
}

const app = Fastify({ logger: true });
const database = new pg.Pool({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 2000,
  query_timeout: 2000,
});

database.on('error', (error) => {
  app.log.warn({ err: error }, 'Idle database connection failed');
});
app.addHook('onClose', async () => database.end());
app.register(healthRoutes, { database, prefix: '/api/v1' });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    try {
      await app.close();
    } catch (error) {
      app.log.error(error);
      process.exitCode = 1;
    }
  });
}

await app.listen({ host: API_HOST, port });
