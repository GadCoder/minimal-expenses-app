-- Up Migration
-- IDs that must never hold an expense again. Nothing else about a deleted expense is kept.
CREATE TABLE deleted_expenses (
  id uuid PRIMARY KEY,
  deleted_at timestamptz NOT NULL DEFAULT now()
);

-- Down Migration
DROP TABLE deleted_expenses;
