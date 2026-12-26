// Storage for pending expenses. The SQL runs on a minimal database interface, so tests can
// use it with Node's SQLite. Tokens are never stored here.
import type { CreateExpenseRequest } from '@expenses/contracts';

import type { NewPendingExpense, PendingExpense, Rejection } from './types';

export type SqlValue = string | number | null;

export type Database = {
  /** Runs one or more statements without parameters. */
  exec: (sql: string) => Promise<void>;
  run: (sql: string, params: SqlValue[]) => Promise<{ changes: number }>;
  all: <T>(sql: string, params: SqlValue[]) => Promise<T[]>;
};

export type PendingStore = Awaited<ReturnType<typeof openPendingStore>>;

// Entry N migrates the schema from version N to N + 1.
const MIGRATIONS = [
  `CREATE TABLE pending_expenses (
     id TEXT PRIMARY KEY NOT NULL,
     amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
     description TEXT NOT NULL,
     spent_on TEXT NOT NULL,
     created_at TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rejected')),
     rejection TEXT CHECK (rejection IN ('invalid', 'conflict')),
     CHECK ((status = 'rejected') = (rejection IS NOT NULL))
   ) STRICT;`,
];

async function migrate(database: Database) {
  // Every committed write must survive the device losing power.
  await database.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
  const [row] = await database.all<{ user_version: number }>('PRAGMA user_version', []);
  const version = row!.user_version;
  if (version > MIGRATIONS.length) throw new Error('The database belongs to a newer version of the app.');

  for (let next = version; next < MIGRATIONS.length; next += 1) {
    try {
      await database.exec(`BEGIN; ${MIGRATIONS[next]} PRAGMA user_version = ${next + 1}; COMMIT;`);
    } catch (error) {
      await database.exec('ROLLBACK').catch(() => {});
      throw error;
    }
  }
}

const COLUMNS = `id, amount_cents AS amountCents, description, spent_on AS spentOn,
  created_at AS createdAt, status, rejection`;

// Matches a row only while it still holds the data that was sent, so the answer to an older
// request can never remove or reject a newer correction.
const SENT = 'id = ? AND amount_cents = ? AND description = ? AND spent_on = ?';
const sentParams = ({ id, amountCents, description, spentOn }: CreateExpenseRequest) => [
  id,
  amountCents,
  description,
  spentOn,
];

export async function openPendingStore(database: Database) {
  await migrate(database);

  return {
    /** Oldest first. */
    list: () =>
      database.all<PendingExpense>(`SELECT ${COLUMNS} FROM pending_expenses ORDER BY created_at, rowid`, []),

    async get(id: string): Promise<PendingExpense | null> {
      const rows = await database.all<PendingExpense>(`SELECT ${COLUMNS} FROM pending_expenses WHERE id = ?`, [id]);
      return rows[0] ?? null;
    },

    async add({ id, amountCents, description, spentOn, createdAt }: NewPendingExpense): Promise<void> {
      // Saving a form again after a reported failure replaces what that attempt may have written.
      await database.run(
        `INSERT INTO pending_expenses (id, amount_cents, description, spent_on, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET amount_cents = excluded.amount_cents,
           description = excluded.description, spent_on = excluded.spent_on,
           status = 'pending', rejection = NULL`,
        [id, amountCents, description, spentOn, createdAt],
      );
    },

    /** Keeps the ID and makes the expense pending again. False if it is no longer stored. */
    async correct({ id, amountCents, description, spentOn }: CreateExpenseRequest): Promise<boolean> {
      const { changes } = await database.run(
        `UPDATE pending_expenses
         SET amount_cents = ?, description = ?, spent_on = ?, status = 'pending', rejection = NULL
         WHERE id = ?`,
        [amountCents, description, spentOn, id],
      );
      return changes > 0;
    },

    /**
     * Changes a rejected expense without making it pending, so it is not sent. False if there
     * is no such expense.
     */
    async revise({ id, amountCents, description, spentOn }: CreateExpenseRequest): Promise<boolean> {
      const { changes } = await database.run(
        `UPDATE pending_expenses SET amount_cents = ?, description = ?, spent_on = ?
         WHERE id = ? AND status = 'rejected'`,
        [amountCents, description, spentOn, id],
      );
      return changes > 0;
    },

    async discard(id: string): Promise<void> {
      await database.run('DELETE FROM pending_expenses WHERE id = ?', [id]);
    },

    /** Removes the expense once the API has this data, or has deleted it. */
    async confirm(sent: CreateExpenseRequest): Promise<void> {
      await database.run(`DELETE FROM pending_expenses WHERE ${SENT}`, sentParams(sent));
    },

    async reject(sent: CreateExpenseRequest, reason: Rejection): Promise<void> {
      await database.run(`UPDATE pending_expenses SET status = 'rejected', rejection = ? WHERE ${SENT}`, [
        reason,
        ...sentParams(sent),
      ]);
    },
  };
}
