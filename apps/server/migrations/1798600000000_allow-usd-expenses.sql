-- Up Migration
ALTER TABLE expenses
  DROP CONSTRAINT expenses_currency_check,
  ADD CONSTRAINT expenses_currency_check CHECK (currency IN ('PEN', 'USD'));

-- Down Migration
-- Fails while there are expenses in US dollars, which the previous schema cannot hold.
ALTER TABLE expenses
  DROP CONSTRAINT expenses_currency_check,
  ADD CONSTRAINT expenses_currency_check CHECK (currency = 'PEN');
