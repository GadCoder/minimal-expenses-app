/// <reference types="node" />
// Real SQLite in place of expo-sqlite.
import { DatabaseSync } from 'node:sqlite';

import type { Database } from '../src/offline/store';

export function nodeDatabase(path = ':memory:'): Database & { close: () => void } {
  const sqlite = new DatabaseSync(path);
  return {
    exec: async (sql) => sqlite.exec(sql),
    run: async (sql, params) => ({ changes: Number(sqlite.prepare(sql).run(...params).changes) }),
    all: async <T>(sql: string, params: (string | number | null)[]) =>
      sqlite.prepare(sql).all(...params).map((row) => ({ ...row })) as T[],
    close: () => sqlite.close(),
  };
}
