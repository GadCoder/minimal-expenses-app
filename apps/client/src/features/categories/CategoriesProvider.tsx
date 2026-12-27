import type { Category } from '@expenses/contracts';
import { createContext, type ReactNode, use, useEffect, useRef, useState } from 'react';

import { createCategory, deleteCategory, getCategories, renameCategory } from '../../api/categories';
import { useOffline } from '../../offline/offlineContext';
import { useSession } from '../access/SessionProvider';
import { type CategoriesState, createCategoryList, INITIAL_CATEGORIES, withCategory, withDeleted } from './categoryList';

type Categories = CategoriesState & {
  reload: () => Promise<void>;
  /** These reject with the request's error, and need a connection. */
  create: (name: string) => Promise<Category>;
  rename: (id: string, name: string) => Promise<Category>;
  remove: (id: string) => Promise<void>;
};

const CategoriesContext = createContext<Categories | null>(null);

/** Shares one list between the month, the forms and the categories screen. */
export function CategoriesProvider({ children }: { children: ReactNode }) {
  const { authorized } = useSession();
  const offline = useOffline();
  const latestOffline = useRef(offline);
  latestOffline.current = offline;
  const [state, setState] = useState(INITIAL_CATEGORIES);
  const [list] = useState(() =>
    createCategoryList({
      download: () => authorized((token) => getCategories(token)),
      cache: offline
        ? {
            read: () => latestOffline.current!.readCategories(),
            write: (categories) => latestOffline.current!.saveCategories(categories),
          }
        : undefined,
      onChange: setState,
    }),
  );

  useEffect(() => {
    void list.restore();
  }, [list]);

  return (
    <CategoriesContext
      value={{
        ...state,
        reload: list.reload,
        create: (name) => list.change(() => authorized((token) => createCategory(name, token)), withCategory),
        rename: (id, name) => list.change(() => authorized((token) => renameCategory(id, name, token)), withCategory),
        remove: (id) =>
          list.change(
            () => authorized((token) => deleteCategory(id, token)),
            (categories) => withDeleted(categories, id),
          ),
      }}
    >
      {children}
    </CategoriesContext>
  );
}

export function useCategories(): Categories {
  const categories = use(CategoriesContext);
  if (!categories) throw new Error('useCategories requires a CategoriesProvider.');
  return categories;
}
