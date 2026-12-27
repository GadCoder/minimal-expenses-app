import type { CreateExpenseRequest, Currency, Expense, UpdateExpenseRequest } from '@expenses/contracts';
import type { Pool, PoolClient } from 'pg';

export type ExpenseStore = ReturnType<typeof createExpenseStore>;

type Row = {
  id: string;
  amount_cents: number;
  currency: Currency;
  payment_method: 'cash';
  description: string;
  spent_on: string;
  category_id: string | null;
  created_at: Date;
};

// The day is read as text, because pg would turn a date into a JavaScript Date in local time.
const COLUMNS = `id, amount_cents, currency, payment_method, description,
  to_char(spent_on, 'YYYY-MM-DD') AS spent_on, category_id, created_at`;

const toExpense = (row: Row): Expense => ({
  id: row.id,
  amountCents: row.amount_cents,
  currency: row.currency,
  paymentMethod: row.payment_method,
  description: row.description,
  spentOn: row.spent_on,
  categoryId: row.category_id,
  createdAt: row.created_at.toISOString(),
});

// Creating and deleting the same ID take turns. Without this, a creation could miss a deletion
// that is being committed, and bring the expense back.
async function lockingId<T>(database: Pool, id: string, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  let broken = false;
  try {
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    // Held until the transaction ends. Statements after it see what the previous holder committed.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('expense'), hashtext($1))", [id]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => (broken = true));
    throw error;
  } finally {
    client.release(broken);
  }
}

export function createExpenseStore(database: Pool) {
  return {
    // Returns the stored expense for the ID, which may hold other data than the given one, or
    // null if the ID was deleted. IDs must be in lower case.
    create({ id, amountCents, currency = 'PEN', description, spentOn, categoryId = null }: CreateExpenseRequest) {
      return lockingId(database, id, async (client) => {
        const deleted = await client.query('SELECT 1 FROM deleted_expenses WHERE id = $1', [id]);
        if (deleted.rows.length > 0) return null;

        const inserted = await client.query<Row>(
          `INSERT INTO expenses (id, amount_cents, description, spent_on, category_id, currency)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING
           RETURNING ${COLUMNS}`,
          [id, amountCents, description, spentOn, categoryId, currency],
        );
        if (inserted.rows[0]) return { created: true, expense: toExpense(inserted.rows[0]) };

        const existing = await client.query<Row>(`SELECT ${COLUMNS} FROM expenses WHERE id = $1`, [id]);
        return { created: false, expense: toExpense(existing.rows[0]!) };
      });
    },

    // Null if there is no such expense. The last write wins. An absent category or currency stays as it is.
    async update(id: string, fields: UpdateExpenseRequest): Promise<Expense | null> {
      const { amountCents, currency, description, spentOn, categoryId } = fields;
      const { rows } = await database.query<Row>(
        `UPDATE expenses SET amount_cents = $2, description = $3, spent_on = $4,
           category_id = CASE WHEN $5::boolean THEN $6::uuid ELSE category_id END,
           currency = COALESCE($7, currency)
         WHERE id = $1
         RETURNING ${COLUMNS}`,
        [id, amountCents, description, spentOn, categoryId !== undefined, categoryId ?? null, currency ?? null],
      );
      return rows[0] ? toExpense(rows[0]) : null;
    },

    // Also remembers an ID that was never stored, because its creation may still be in flight.
    delete(id: string): Promise<void> {
      return lockingId(database, id, async (client) => {
        await client.query('INSERT INTO deleted_expenses (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [id]);
        await client.query('DELETE FROM expenses WHERE id = $1', [id]);
      });
    },

    async listMonth(month: string): Promise<Expense[]> {
      const { rows } = await database.query<Row>(
        `SELECT ${COLUMNS} FROM expenses
         WHERE expenses.spent_on >= $1::date AND expenses.spent_on < $1::date + interval '1 month'
         ORDER BY expenses.spent_on DESC, expenses.created_at DESC, expenses.id DESC`,
        [`${month}-01`],
      );
      return rows.map(toExpense);
    },
  };
}
