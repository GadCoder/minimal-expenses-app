import { randomUUID } from 'node:crypto';

import type { Category } from '@expenses/contracts';
import type { Pool } from 'pg';

export type CategoryStore = ReturnType<typeof createCategoryStore>;

type Row = { id: string; name: string; deleted: boolean };

const COLUMNS = 'id, name, deleted_at IS NOT NULL AS deleted';

// The only place that orders categories. Clients keep the order they receive.
const spanish = new Intl.Collator('es');

const isNameTaken = (error: unknown) => {
  const { code, constraint } = error as { code?: string; constraint?: string };
  return code === '23505' && constraint === 'categories_name';
};

export function createCategoryStore(database: Pool) {
  return {
    /** Active and deleted ones, in alphabetical order. */
    async list(): Promise<Category[]> {
      const { rows } = await database.query<Row>(`SELECT ${COLUMNS} FROM categories`);
      return rows.sort((a, b) => spanish.compare(a.name, b.name));
    },

    /** True for deleted ones too. Rows are never removed, so the answer stays true. */
    async exists(id: string): Promise<boolean> {
      const { rows } = await database.query('SELECT 1 FROM categories WHERE id = $1', [id]);
      return rows.length > 0;
    },

    // Restores the deleted category with this name, if there is one. Null if an active one has it.
    // One statement, so concurrent requests cannot create the name twice.
    async create(name: string): Promise<Category | null> {
      const { rows } = await database.query<Row>(
        `INSERT INTO categories (id, name) VALUES ($1, $2)
         ON CONFLICT (lower(name)) DO UPDATE SET name = excluded.name, deleted_at = NULL
         WHERE categories.deleted_at IS NOT NULL
         RETURNING ${COLUMNS}`,
        [randomUUID(), name],
      );
      return rows[0] ?? null;
    },

    /** `taken` says what kind of category already has the name. Null if there is no active one to rename. */
    async rename(id: string, name: string): Promise<Category | { taken: 'active' | 'deleted' } | null> {
      try {
        const { rows } = await database.query<Row>(
          `UPDATE categories SET name = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING ${COLUMNS}`,
          [id, name],
        );
        return rows[0] ?? null;
      } catch (error) {
        if (!isNameTaken(error)) throw error;
        const { rows } = await database.query<Row>(
          `SELECT ${COLUMNS} FROM categories WHERE lower(name) = lower($1) AND id <> $2`,
          [name, id],
        );
        return { taken: rows[0]?.deleted ? 'deleted' : 'active' };
      }
    },

    /** Only marks it, so its expenses keep it. Safe to repeat. */
    async delete(id: string): Promise<void> {
      await database.query('UPDATE categories SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL', [id]);
    },
  };
}
