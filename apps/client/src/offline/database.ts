import { openDatabaseAsync } from 'expo-sqlite';

import type { Database } from './store';

export async function openDatabase(): Promise<Database> {
  const database = await openDatabaseAsync('offline.db');
  return {
    exec: (sql) => database.execAsync(sql),
    run: (sql, params) => database.runAsync(sql, params),
    all: <T>(sql: string, params: (string | number | null)[]) => database.getAllAsync<T>(sql, params),
  };
}
