// How categories are named and offered. Free of React Native imports, so it runs in Node tests.
import type { Category } from '@expenses/contracts';

export const NO_CATEGORY = 'Sin categoría';

export const MAX_NAME_LENGTH = 40;

/** Undefined while the category's name is unknown. */
export function categoryName(categories: readonly Category[] | null, id: string | null): string | undefined {
  return id === null ? NO_CATEGORY : categories?.find((category) => category.id === id)?.name;
}

export type CategoryOption = { id: string | null; label: string };

/**
 * What a form offers: none, the active categories, and the expense's own one even if it was
 * deleted or its name is unknown, so it is never lost. `initial` is what the expense had when
 * the form opened, and `value` is what is chosen now.
 */
export function categoryOptions(
  categories: readonly Category[] | null,
  initial: string | null,
  value: string | null,
): CategoryOption[] {
  const options: CategoryOption[] = [{ id: null, label: NO_CATEGORY }];
  for (const { id, name, deleted } of categories ?? []) {
    if (!deleted) options.push({ id, label: name });
    else if (id === initial || id === value) options.push({ id, label: `${name} (eliminada)` });
  }
  for (const id of [initial, value]) {
    if (id !== null && !options.some((option) => option.id === id)) options.push({ id, label: 'Categoría actual' });
  }
  return options;
}
