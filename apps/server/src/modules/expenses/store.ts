import type { CreateExpenseRequest, Expense } from '@expenses/contracts';
import type { Pool } from 'pg';

export type ExpenseStore = ReturnType<typeof createExpenseStore>;

type Row = {
  id: string;
  amount_cents: number;
  currency: 'PEN';
  payment_method: 'cash';
  description: string;
  spent_on: string;
  created_at: Date;
};

// The day is read as text, because pg would turn a date into a JavaScript Date in local time.
const COLUMNS = `id, amount_cents, currency, payment_method, description,
  to_char(spent_on, 'YYYY-MM-DD') AS spent_on, created_at`;

const toExpense = (row: Row): Expense => ({
  id: row.id,
  amountCents: row.amount_cents,
  currency: row.currency,
  paymentMethod: row.payment_method,
  description: row.description,
  spentOn: row.spent_on,
  createdAt: row.created_at.toISOString(),
});

export function createExpenseStore(database: Pool) {
  return {
    // Returns the stored expense for the ID, which may hold other data than the given one.
    async create({ id, amountCents, description, spentOn }: CreateExpenseRequest) {
      // The primary key settles concurrent requests: one inserts and the others wait for it.
      const inserted = await database.query<Row>(
        `INSERT INTO expenses (id, amount_cents, description, spent_on)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO NOTHING
         RETURNING ${COLUMNS}`,
        [id, amountCents, description, spentOn],
      );
      if (inserted.rows[0]) return { created: true, expense: toExpense(inserted.rows[0]) };

      const existing = await database.query<Row>(`SELECT ${COLUMNS} FROM expenses WHERE id = $1`, [id]);
      return { created: false, expense: toExpense(existing.rows[0]!) };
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
