-- Up Migration
CREATE TABLE categories (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40 AND name = btrim(name)),
  -- A deleted category keeps its row, so the expenses that have it can still name it.
  deleted_at timestamptz
);

-- Deleted categories keep their names too. Creating one of those names restores its row.
CREATE UNIQUE INDEX categories_name ON categories (lower(name));

INSERT INTO categories (id, name)
VALUES (gen_random_uuid(), 'Comida'), (gen_random_uuid(), 'Transporte'),
  (gen_random_uuid(), 'Casa'), (gen_random_uuid(), 'Salud');

ALTER TABLE expenses ADD COLUMN category_id uuid REFERENCES categories (id);

-- Down Migration
ALTER TABLE expenses DROP COLUMN category_id;
DROP TABLE categories;
