import pg from 'pg';

import { buildApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig(process.env);
const database = new pg.Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 2000,
  query_timeout: 2000,
});
const app = await buildApp({ database, config, logger: true });

database.on('error', (error) => {
  app.log.warn({ err: error }, 'Idle database connection failed');
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    try {
      await app.close();
      await database.end();
    } catch (error) {
      app.log.error(error);
      process.exitCode = 1;
    }
  });
}

await app.listen({ host: config.host, port: config.port });
