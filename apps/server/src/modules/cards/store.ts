import type { Card, CardFields } from '@expenses/contracts';
import type { Pool } from 'pg';

export type CardStore = ReturnType<typeof createCardStore>;

const COLUMNS = `id, name, brand, last_four AS "lastFour", closing_day AS "closingDay",
  payment_day AS "paymentDay", deleted_at IS NOT NULL AS deleted`;

// The only place that orders cards. Clients keep the order they receive.
const spanish = new Intl.Collator('es');
const inOrder = (a: Card, b: Card) =>
  spanish.compare(a.name, b.name) ||
  spanish.compare(a.lastFour ?? '', b.lastFour ?? '') ||
  a.id.localeCompare(b.id);

const values = ({ name, brand, lastFour = null, closingDay, paymentDay }: CardFields) => [
  name,
  brand,
  lastFour,
  closingDay,
  paymentDay,
];

export function createCardStore(database: Pool) {
  return {
    /** Active and deleted ones, in alphabetical order. */
    async list(): Promise<Card[]> {
      const { rows } = await database.query<Card>(`SELECT ${COLUMNS} FROM cards`);
      return rows.sort(inOrder);
    },

    /** True for deleted ones too. Rows are never removed, so the answer stays true. */
    async exists(id: string): Promise<boolean> {
      const { rows } = await database.query('SELECT 1 FROM cards WHERE id = $1', [id]);
      return rows.length > 0;
    },

    /**
     * Returns the stored card for the ID, which may hold other data than the given one, or be
     * deleted. It is never brought back. IDs must be in lower case.
     */
    async create(id: string, fields: CardFields): Promise<{ created: boolean; card: Card }> {
      const inserted = await database.query<Card>(
        `INSERT INTO cards (id, name, brand, last_four, closing_day, payment_day)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING
         RETURNING ${COLUMNS}`,
        [id, ...values(fields)],
      );
      if (inserted.rows[0]) return { created: true, card: inserted.rows[0] };
      const existing = await database.query<Card>(`SELECT ${COLUMNS} FROM cards WHERE id = $1`, [id]);
      return { created: false, card: existing.rows[0]! };
    },

    /** Null if there is no active card to change. The last write wins. */
    async update(id: string, fields: CardFields): Promise<Card | null> {
      const { rows } = await database.query<Card>(
        `UPDATE cards SET name = $2, brand = $3, last_four = $4, closing_day = $5, payment_day = $6
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING ${COLUMNS}`,
        [id, ...values(fields)],
      );
      return rows[0] ?? null;
    },

    /** Only marks it, so its expenses keep it. Safe to repeat. */
    async delete(id: string): Promise<void> {
      await database.query('UPDATE cards SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL', [id]);
    },
  };
}
