// Amounts are integer cents. Parsing and formatting work on digits, never on floating point,
// and avoid Intl features that Hermes may lack.
import type { Currency } from '@expenses/contracts';

/** In the order they are offered and shown. */
export const CURRENCIES: readonly Currency[] = ['PEN', 'USD'];

export const CURRENCY_SYMBOLS: Record<Currency, string> = { PEN: 'S/', USD: 'US$' };

export const CURRENCY_NAMES: Record<Currency, string> = { PEN: 'soles', USD: 'dólares' };

export const MAX_AMOUNT_CENTS = 99_999_999;

export type ParsedAmount = { cents: number } | { error: string };

export function parseAmount(input: string, currency: Currency): ParsedAmount {
  const text = input.trim();
  if (!text) return { error: 'Escribe el monto.' };

  // One separator with at most two digits. "1,248" or "1.248,50" could mean two things.
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) {
    return /^[\d.,\s]+$/.test(text)
      ? { error: 'Usa un solo punto o coma, con hasta dos decimales y sin separar los miles.' }
      : { error: 'Escribe solo un número, como 12.50.' };
  }

  const [, units = '', decimals = ''] = match;
  const cents = Number(units) * 100 + Number(decimals.padEnd(2, '0'));
  if (cents === 0) return { error: 'El monto debe ser mayor que cero.' };
  if (cents > MAX_AMOUNT_CENTS) return { error: `El máximo es ${formatAmount(MAX_AMOUNT_CENTS, currency)}.` };
  return { cents };
}

/** Formats cents as "S/ 1,248.50" or "US$ 1,248.50". */
export function formatAmount(cents: number, currency: Currency): string {
  const digits = String(cents).padStart(3, '0');
  const units = digits.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, ',');
  // The space does not break, so the currency stays with its amount.
  return `${CURRENCY_SYMBOLS[currency]}\u00a0${units}.${digits.slice(-2)}`;
}

/** The text of an amount field that parses back to the same cents, such as "1248.50". */
export const amountText = (cents: number): string =>
  `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
