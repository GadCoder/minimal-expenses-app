// The card form's values, their rules, and what the owner reads when a change fails. Free of
// React Native imports, so it runs in Node tests.
import type { Card, CardBrand, CardFields } from '@expenses/contracts';

import { nameError } from '../categories/failures';

/** As typed. */
export type CardValues = {
  name: string;
  brand: CardBrand | null;
  lastFour: string;
  closingDay: string;
  paymentDay: string;
};

export type CardErrors = Partial<Record<keyof CardValues, string>>;

export const cardValues = (card?: Card): CardValues => ({
  name: card?.name ?? '',
  brand: card?.brand ?? null,
  lastFour: card?.lastFour ?? '',
  closingDay: card ? String(card.closingDay) : '',
  paymentDay: card ? String(card.paymentDay) : '',
});

/** Keeps at most `length` digits, so nothing else can be typed or pasted. */
export const onlyDigits = (text: string, length: number): string => text.replace(/[^0-9]/g, '').slice(0, length);

const day = (text: string) => (/^[0-9]{1,2}$/.test(text) && Number(text) >= 1 && Number(text) <= 31 ? Number(text) : null);

export function readCard(values: CardValues): { fields: CardFields } | { errors: CardErrors } {
  const { brand, lastFour } = values;
  const closingDay = day(values.closingDay);
  const paymentDay = day(values.paymentDay);
  const name = nameError(values.name);
  const digitsMissing = lastFour !== '' && !/^[0-9]{4}$/.test(lastFour);
  if (name || !brand || digitsMissing || closingDay === null || paymentDay === null) {
    const dayError = 'Escribe un día del 1 al 31.';
    return {
      errors: {
        name,
        brand: brand ? undefined : 'Elige la marca.',
        lastFour: digitsMissing ? 'Escribe los 4 dígitos o deja el campo vacío.' : undefined,
        closingDay: closingDay === null ? dayError : undefined,
        paymentDay: paymentDay === null ? dayError : undefined,
      },
    };
  }
  return { fields: { name: values.name.trim(), brand, lastFour: lastFour || null, closingDay, paymentDay } };
}

export const isSameCard = (card: Card, fields: CardFields): boolean =>
  card.name === fields.name &&
  card.brand === fields.brand &&
  card.lastFour === (fields.lastFour ?? null) &&
  card.closingDay === fields.closingDay &&
  card.paymentDay === fields.paymentDay;

/** `status` is null when there was no usable response. */
export function describeCardSaveFailure(status: number | null): string {
  if (status === null) {
    return 'No pudimos confirmar el guardado: se necesita conexión con el servidor. Tus datos siguen aquí; vuelve a intentarlo.';
  }
  if (status === 404) return 'Esta tarjeta se eliminó en otro lugar.';
  if (status === 409) {
    return 'Un intento anterior ya guardó esta tarjeta con otros datos. Revisa la lista antes de volver a agregarla.';
  }
  if (status === 400) return 'El servidor rechazó la tarjeta. Revisa los datos e inténtalo de nuevo.';
  return 'El servidor no pudo guardar la tarjeta. Tus datos siguen aquí; inténtalo de nuevo.';
}

export function describeCardRemoveFailure(status: number | null): string {
  if (status === null) {
    return 'No pudimos confirmar la eliminación: se necesita conexión con el servidor. Inténtalo de nuevo.';
  }
  return 'El servidor no pudo eliminar la tarjeta. Inténtalo de nuevo.';
}
