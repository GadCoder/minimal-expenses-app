-- Up Migration
CREATE TABLE cards (
  -- Chosen by the client, so a repeated creation makes one card.
  id uuid PRIMARY KEY,
  -- Names may repeat, since the digits tell cards apart.
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40 AND name = btrim(name)),
  brand text NOT NULL CHECK (brand IN ('visa', 'mastercard', 'amex', 'diners', 'other')),
  -- Only the last four digits are ever stored, never a full number.
  last_four text CHECK (last_four ~ '^[0-9]{4}$'),
  closing_day smallint NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
  payment_day smallint NOT NULL CHECK (payment_day BETWEEN 1 AND 31),
  -- A deleted card keeps its row, so the expenses that have it can still name it.
  deleted_at timestamptz
);

-- Existing expenses stay as cash, without a card.
ALTER TABLE expenses
  ADD COLUMN card_id uuid REFERENCES cards (id),
  DROP CONSTRAINT expenses_payment_method_check,
  ADD CONSTRAINT expenses_payment_method_check CHECK (payment_method IN ('cash', 'card')),
  ADD CONSTRAINT expenses_payment_card CHECK ((payment_method = 'card') = (card_id IS NOT NULL));

-- Down Migration
-- Fails while there are card purchases, which the previous schema cannot hold.
ALTER TABLE expenses
  DROP COLUMN card_id,
  DROP CONSTRAINT expenses_payment_method_check,
  ADD CONSTRAINT expenses_payment_method_check CHECK (payment_method = 'cash');
DROP TABLE cards;
