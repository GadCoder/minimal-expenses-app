import pg from 'pg';

import { migrate } from '../src/migrate.js';

const DEVELOPMENT_URL = 'postgresql://expenses:expenses@127.0.0.1:55432/expenses';

// Tests always run against expenses_test on the configured server, never the development database.
// A test file that needs tables of its own passes a schema name, since files run in parallel.
export async function createTestDatabase(schema?: string): Promise<pg.Pool> {
  const url = new URL(process.env.DATABASE_URL ?? DEVELOPMENT_URL);
  const maintenanceUrl = url.toString();
  url.pathname = '/expenses_test';

  const maintenance = new pg.Client({ connectionString: maintenanceUrl });
  await maintenance.connect();
  try {
    // One test file at a time creates and migrates. Closing the connection releases the lock.
    await maintenance.query("SELECT pg_advisory_lock(hashtext('expenses_test setup'))");
    const existing = await maintenance.query("SELECT 1 FROM pg_database WHERE datname = 'expenses_test'");
    if (existing.rowCount === 0) await maintenance.query('CREATE DATABASE expenses_test');
    await migrate(url.toString(), () => {}, schema);
  } finally {
    await maintenance.end();
  }

  return new pg.Pool({ connectionString: url.toString(), options: schema && `-c search_path=${schema}` });
}
