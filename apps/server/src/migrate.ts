import { fileURLToPath } from 'node:url';

import { runner, type RunnerOption } from 'node-pg-migrate';

/** `schema` keeps test files apart and is left unset everywhere else. */
export async function migrate(databaseUrl: string, log?: RunnerOption['log'], schema?: string): Promise<void> {
  await runner({
    ...(schema && { schema, createSchema: true, migrationsSchema: schema }),
    databaseUrl,
    dir: fileURLToPath(new URL('../migrations', import.meta.url)),
    direction: 'up',
    migrationsTable: 'pgmigrations',
    log,
  });
}
