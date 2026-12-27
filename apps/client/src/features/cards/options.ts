// How cards are named and offered. Free of React Native imports, so it runs in Node tests.
import type { Card, CardBrand } from '@expenses/contracts';

/** A payment without a card. */
export const DIRECT_PAYMENT = 'Efectivo / Yape / Plin';

export const BRAND_NAMES: Record<CardBrand, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  diners: 'Diners Club',
  other: 'Otra',
};

/** In the order they are offered. */
export const BRANDS = Object.keys(BRAND_NAMES) as CardBrand[];

type Named = Pick<Card, 'name' | 'lastFour'>;

// The dots and the digits stay together.
const digits = (lastFour: string) => `··\u00a0${lastFour}`;

/** "BCP ·· 4821", or just the name. */
export const cardLabel = ({ name, lastFour }: Named): string => (lastFour ? `${name} ${digits(lastFour)}` : name);

/** What screen readers say. */
export const cardSpokenLabel = ({ name, brand, lastFour }: Named & Pick<Card, 'brand'>): string =>
  [name, brand === 'other' ? 'otra marca' : BRAND_NAMES[brand], lastFour && `terminada en ${lastFour}`]
    .filter(Boolean)
    .join(', ');

export type CardMark = {
  /** Null while the card is unknown. */
  brand: CardBrand | null;
  label: string;
  spokenLabel: string;
};

/** How a row of the month shows its card: the digits, or else the name, beside the icon. */
export function rowCard(cards: readonly Card[] | null, id: string): CardMark {
  const card = cards?.find((other) => other.id === id);
  if (!card) return { brand: null, label: 'Tarjeta', spokenLabel: 'tarjeta' };
  return {
    brand: card.brand,
    label: card.lastFour ? digits(card.lastFour) : card.name,
    spokenLabel: cardSpokenLabel(card),
  };
}

export type PaymentOption = {
  id: string | null;
  label: string;
  spokenLabel?: string;
  /** Missing for a direct payment. */
  brand?: CardBrand | null;
};

/**
 * What a form offers: a direct payment, the active cards, and the expense's own one even if it
 * was deleted or is unknown, so it is never lost. `initial` is what the expense had when the form
 * opened, and `value` is what is chosen now.
 */
export function paymentOptions(
  cards: readonly Card[] | null,
  initial: string | null,
  value: string | null,
): PaymentOption[] {
  const options: PaymentOption[] = [{ id: null, label: DIRECT_PAYMENT }];
  for (const card of cards ?? []) {
    if (card.deleted && card.id !== initial && card.id !== value) continue;
    const suffix = card.deleted ? ' (eliminada)' : '';
    options.push({
      id: card.id,
      brand: card.brand,
      label: cardLabel(card) + suffix,
      spokenLabel: cardSpokenLabel(card) + suffix,
    });
  }
  for (const id of [initial, value]) {
    if (id !== null && !options.some((option) => option.id === id)) {
      options.push({ id, brand: null, label: 'Tarjeta actual' });
    }
  }
  return options;
}
