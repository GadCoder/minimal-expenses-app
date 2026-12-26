import { fileURLToPath } from 'node:url';

import { runner, type RunnerOption } from 'node-pg-migrate';

export async function migrate(databaseUrl: string, log?: RunnerOption['log']): Promise<void> {
  await runner({
    databaseUrl,
    dir: fileURLToPath(new URL('../migrations', import.meta.url)),
    direction: 'up',
    migrationsTable: 'pgmigrations',
    log,
  });
}
