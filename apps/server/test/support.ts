import pg from 'pg';

import { migrate } from '../src/migrate.js';

const DEVELOPMENT_URL = 'postgresql://expenses:expenses@127.0.0.1:55432/expenses';

// Tests always run against expenses_test on the configured server, never the development database.
export async function createTestDatabase(): Promise<pg.Pool> {
  const url = new URL(process.env.DATABASE_URL ?? DEVELOPMENT_URL);
  const maintenanceUrl = url.toString();
  url.pathname = '/expenses_test';

  const maintenance = new pg.Client({ connectionString: maintenanceUrl });
  await maintenance.connect();
  try {
    const existing = await maintenance.query("SELECT 1 FROM pg_database WHERE datname = 'expenses_test'");
    if (existing.rowCount === 0) await maintenance.query('CREATE DATABASE expenses_test');
  } finally {
    await maintenance.end();
  }

  await migrate(url.toString(), () => {});
  return new pg.Pool({ connectionString: url.toString() });
}
