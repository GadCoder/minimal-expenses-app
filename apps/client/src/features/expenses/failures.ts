// What the owner reads when a change to a saved expense fails. Free of React Native imports,
// so it runs in Node tests.
import type { UpdateExpenseRequest } from '@expenses/contracts';

/** `status` is null when there was no usable response. */
export function describeSaveFailure(status: number | null): string {
  if (status === null) {
    return 'No pudimos confirmar que los cambios se guardaran: se necesita conexión con el servidor. Tus datos siguen aquí; vuelve a intentarlo.';
  }
  if (status >= 500) return 'El servidor no pudo guardar los cambios. Tus datos siguen aquí; inténtalo de nuevo.';
  return 'El servidor rechazó los cambios. Revisa los datos e inténtalo de nuevo.';
}

export function describeDeleteFailure(status: number | null): string {
  if (status === null) {
    return 'No pudimos confirmar la eliminación: se necesita conexión con el servidor. Inténtalo de nuevo.';
  }
  return 'El servidor no pudo eliminar el gasto. Inténtalo de nuevo.';
}

export const isUnchanged = (saved: UpdateExpenseRequest, values: UpdateExpenseRequest): boolean =>
  saved.amountCents === values.amountCents &&
  saved.currency === values.currency &&
  saved.description === values.description &&
  saved.spentOn === values.spentOn &&
  (saved.categoryId ?? null) === (values.categoryId ?? null) &&
  (saved.cardId ?? null) === (values.cardId ?? null);
