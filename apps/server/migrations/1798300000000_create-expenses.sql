-- Up Migration
CREATE TABLE expenses (
  id uuid PRIMARY KEY,
  amount_cents integer NOT NULL CHECK (amount_cents BETWEEN 1 AND 99999999),
  currency text NOT NULL DEFAULT 'PEN' CHECK (currency = 'PEN'),
  payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method = 'cash'),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 200 AND description = btrim(description)),
  spent_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Serves a month's list in its display order.
CREATE INDEX expenses_by_day ON expenses (spent_on DESC, created_at DESC, id DESC);

-- Down Migration
DROP TABLE expenses;
