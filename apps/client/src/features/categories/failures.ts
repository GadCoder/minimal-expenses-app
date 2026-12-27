// What the owner reads when a change to a category fails. Free of React Native imports, so it
// runs in Node tests.
import { MAX_NAME_LENGTH } from './options';

/** The problem with a typed name, if any. */
export function nameError(name: string): string | undefined {
  const text = name.trim();
  if (!text) return 'Escribe un nombre.';
  return [...text].length > MAX_NAME_LENGTH ? `Usa como máximo ${MAX_NAME_LENGTH} caracteres.` : undefined;
}

/** `status` is null when there was no usable response. */
export function describeNameFailure(status: number | null, conflict?: 'active' | 'deleted'): string {
  if (status === null) {
    return 'No pudimos confirmar el guardado: se necesita conexión con el servidor. Tu texto sigue aquí; vuelve a intentarlo.';
  }
  if (status === 409) {
    return conflict === 'deleted'
      ? 'Una categoría eliminada tiene ese nombre. Para recuperarla, créala de nuevo.'
      : 'Ya existe una categoría con ese nombre.';
  }
  if (status === 404) return 'Esta categoría se eliminó en otro lugar.';
  if (status === 400) return 'El servidor rechazó el nombre. Prueba con otro.';
  return 'El servidor no pudo guardar la categoría. Inténtalo de nuevo.';
}

export function describeRemoveFailure(status: number | null): string {
  if (status === null) {
    return 'No pudimos confirmar la eliminación: se necesita conexión con el servidor. Inténtalo de nuevo.';
  }
  return 'El servidor no pudo eliminar la categoría. Inténtalo de nuevo.';
}
