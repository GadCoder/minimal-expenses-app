import { useEffect } from 'react';

import { useCategories } from '../categories/CategoriesProvider';
import { categoryOptions } from '../categories/options';

/** What the category field offers, and what to say while there is no list. */
export function useCategoryChoices(initial: string | null, value: string | null) {
  const { categories, failed, reload } = useCategories();

  useEffect(() => {
    void reload();
  }, [reload]);

  const note = categories
    ? null
    : failed
      ? 'No se pudieron cargar las categorías. Puedes guardar sin elegir una.'
      : 'Cargando categorías…';
  return { options: categoryOptions(categories, initial, value), note };
}
