// The categories the app knows: what it last downloaded and, on Android, what it kept from
// before. Free of React Native imports, so it runs in Node tests.
import type { Category } from '@expenses/contracts';

import { createRequestTracker } from '../expenses/requestTracker';

export type CategoriesState = {
  /** Null until they are known. */
  categories: Category[] | null;
  loading: boolean;
  /** The last download failed. */
  failed: boolean;
};

export const INITIAL_CATEGORIES: CategoriesState = { categories: null, loading: false, failed: false };

type CategoryListOptions = {
  download: () => Promise<Category[]>;
  /** Missing on web, which stores nothing. */
  cache?: {
    read: () => Promise<Category[] | null>;
    write: (categories: Category[]) => Promise<void>;
  };
  onChange: (state: CategoriesState) => void;
};

export function createCategoryList({ download, cache, onChange }: CategoryListOptions) {
  let state = INITIAL_CATEGORIES;
  // Downloads started before a change are ignored, so they cannot bring old data back.
  const requests = createRequestTracker();
  let writes = Promise.resolve();

  function set(change: Partial<CategoriesState>) {
    state = { ...state, ...change };
    onChange(state);
  }

  function keep(categories: Category[]) {
    set({ categories });
    // One write at a time, so the newest list is the one that stays.
    if (cache) writes = writes.then(() => cache.write(categories)).catch(() => {});
  }

  async function reload() {
    const isLatest = requests.start('categories');
    set({ loading: true });
    try {
      const categories = await download();
      if (!isLatest()) return;
      keep(categories);
      set({ loading: false, failed: false });
    } catch {
      if (isLatest()) set({ loading: false, failed: true });
    }
  }

  return {
    reload,

    /** Shows the kept list, unless a download already arrived. */
    async restore() {
      const kept = await cache?.read().catch(() => null);
      if (kept && state.categories === null) set({ categories: kept });
    },

    /**
     * Runs a request that changes categories, shows its result and downloads them again, also
     * after a failure, which may mean they changed elsewhere.
     */
    async change<T>(request: () => Promise<T>, apply: (categories: Category[], result: T) => Category[]): Promise<T> {
      requests.outdateAll();
      try {
        const result = await request();
        requests.outdateAll();
        if (state.categories) keep(apply(state.categories, result));
        return result;
      } finally {
        void reload();
      }
    },
  };
}

/** A new one goes last until the next download sorts it. */
export const withCategory = (categories: Category[], category: Category): Category[] =>
  categories.some(({ id }) => id === category.id)
    ? categories.map((other) => (other.id === category.id ? category : other))
    : [...categories, category];

export const withDeleted = (categories: Category[], id: string): Category[] =>
  categories.map((category) => (category.id === id ? { ...category, deleted: true } : category));
