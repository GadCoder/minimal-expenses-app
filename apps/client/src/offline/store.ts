// Storage for pending expenses and the downloaded categories and cards. The SQL runs on a minimal
// database interface, so tests can use it with Node's SQLite. Tokens are never stored here.
import type { Card, Category } from '@expenses/contracts';

import type { LocalExpense, NewPendingExpense, PendingExpense, Rejection } from './types';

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
  // The downloaded categories are one row, so a single statement replaces them all.
  `ALTER TABLE pending_expenses ADD COLUMN category_id TEXT;
   CREATE TABLE category_cache (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     categories TEXT NOT NULL
   ) STRICT;`,
  // Expenses that were already pending are in soles.
  `ALTER TABLE pending_expenses ADD COLUMN currency TEXT NOT NULL DEFAULT 'PEN' CHECK (currency IN ('PEN', 'USD'));`,
  // Expenses that were already pending are direct payments.
  `ALTER TABLE pending_expenses ADD COLUMN card_id TEXT;
   CREATE TABLE card_cache (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     cards TEXT NOT NULL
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

const COLUMNS = `id, amount_cents AS amountCents, currency, description, spent_on AS spentOn,
  category_id AS categoryId, card_id AS cardId, created_at AS createdAt, status, rejection`;

// Matches a row only while it still holds the data that was sent, so the answer to an older
// request can never remove or reject a newer correction.
// `IS` also matches no category or card with none, which `=` does not.
const SENT = `id = ? AND amount_cents = ? AND currency = ? AND description = ? AND spent_on = ?
  AND category_id IS ? AND card_id IS ?`;
const sentParams = ({ id, amountCents, currency, description, spentOn, categoryId, cardId }: LocalExpense) => [
  id,
  amountCents,
  currency,
  description,
  spentOn,
  categoryId ?? null,
  cardId ?? null,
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

    async add(expense: NewPendingExpense): Promise<void> {
      const { id, amountCents, currency, description, spentOn, categoryId, cardId, createdAt } = expense;
      // Saving a form again after a reported failure replaces what that attempt may have written.
      await database.run(
        `INSERT INTO pending_expenses
           (id, amount_cents, currency, description, spent_on, category_id, card_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET amount_cents = excluded.amount_cents, currency = excluded.currency,
           description = excluded.description, spent_on = excluded.spent_on,
           category_id = excluded.category_id, card_id = excluded.card_id, status = 'pending', rejection = NULL`,
        [id, amountCents, currency, description, spentOn, categoryId, cardId, createdAt],
      );
    },

    /** Keeps the ID and makes the expense pending again. False if it is no longer stored. */
    async correct({ id, amountCents, currency, description, spentOn, categoryId, cardId }: LocalExpense): Promise<boolean> {
      const { changes } = await database.run(
        `UPDATE pending_expenses
         SET amount_cents = ?, currency = ?, description = ?, spent_on = ?, category_id = ?, card_id = ?,
           status = 'pending', rejection = NULL
         WHERE id = ?`,
        [amountCents, currency, description, spentOn, categoryId ?? null, cardId ?? null, id],
      );
      return changes > 0;
    },

    /**
     * Changes a rejected expense without making it pending, so it is not sent. False if there
     * is no such expense.
     */
    async revise({ id, amountCents, currency, description, spentOn, categoryId, cardId }: LocalExpense): Promise<boolean> {
      const { changes } = await database.run(
        `UPDATE pending_expenses
         SET amount_cents = ?, currency = ?, description = ?, spent_on = ?, category_id = ?, card_id = ?
         WHERE id = ? AND status = 'rejected'`,
        [amountCents, currency, description, spentOn, categoryId ?? null, cardId ?? null, id],
      );
      return changes > 0;
    },

    async discard(id: string): Promise<void> {
      await database.run('DELETE FROM pending_expenses WHERE id = ?', [id]);
    },

    /** Removes the expense once the API has this data, or has deleted it. */
    async confirm(sent: LocalExpense): Promise<void> {
      await database.run(`DELETE FROM pending_expenses WHERE ${SENT}`, sentParams(sent));
    },

    async reject(sent: LocalExpense, reason: Rejection): Promise<void> {
      await database.run(`UPDATE pending_expenses SET status = 'rejected', rejection = ? WHERE ${SENT}`, [
        reason,
        ...sentParams(sent),
      ]);
    },

    /** The last saved download, or null if there is none. */
    async readCategories(): Promise<Category[] | null> {
      const [row] = await database.all<{ categories: string }>('SELECT categories FROM category_cache', []);
      return row ? (JSON.parse(row.categories) as Category[]) : null;
    },

    async saveCategories(categories: readonly Category[]): Promise<void> {
      await database.run('INSERT OR REPLACE INTO category_cache (id, categories) VALUES (1, ?)', [
        JSON.stringify(categories),
      ]);
    },

    /** The last saved download, or null if there is none. */
    async readCards(): Promise<Card[] | null> {
      const [row] = await database.all<{ cards: string }>('SELECT cards FROM card_cache', []);
      return row ? (JSON.parse(row.cards) as Card[]) : null;
    },

    async saveCards(cards: readonly Card[]): Promise<void> {
      await database.run('INSERT OR REPLACE INTO card_cache (id, cards) VALUES (1, ?)', [JSON.stringify(cards)]);
    },
  };
}
