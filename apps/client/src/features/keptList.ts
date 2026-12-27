// A list the owner manages, such as categories or cards: what the app last downloaded and, on
// Android, what it kept from before. Free of React Native imports, so it runs in Node tests.
import { createRequestTracker } from './expenses/requestTracker';

export type KeptState<T> = {
  /** Null until they are known. */
  items: T[] | null;
  loading: boolean;
  /** The last download failed. */
  failed: boolean;
};

export const INITIAL_STATE: KeptState<never> = { items: null, loading: false, failed: false };

/** Deleted items stay in the list, so expenses that have them can still name them. */
type Item = { id: string; deleted: boolean };

type KeptListOptions<T> = {
  download: () => Promise<T[]>;
  /** Missing on web, which stores nothing. */
  cache?: {
    read: () => Promise<T[] | null>;
    write: (items: T[]) => Promise<void>;
  };
  onChange: (state: KeptState<T>) => void;
};

export function createKeptList<T>({ download, cache, onChange }: KeptListOptions<T>) {
  let state: KeptState<T> = INITIAL_STATE;
  // Downloads started before a change are ignored, so they cannot bring old data back.
  const requests = createRequestTracker();
  let writes = Promise.resolve();

  function set(change: Partial<KeptState<T>>) {
    state = { ...state, ...change };
    onChange(state);
  }

  function keep(items: T[]) {
    set({ items });
    // One write at a time, so the newest list is the one that stays.
    if (cache) writes = writes.then(() => cache.write(items)).catch(() => {});
  }

  async function reload() {
    const isLatest = requests.start('list');
    set({ loading: true });
    try {
      const items = await download();
      if (!isLatest()) return;
      keep(items);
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
      if (kept && state.items === null) set({ items: kept });
    },

    /**
     * Runs a request that changes the list, shows its result and downloads it again, also
     * after a failure, which may mean it changed elsewhere.
     */
    async change<R>(request: () => Promise<R>, apply: (items: T[], result: R) => T[]): Promise<R> {
      requests.outdateAll();
      try {
        const result = await request();
        requests.outdateAll();
        if (state.items) keep(apply(state.items, result));
        return result;
      } finally {
        void reload();
      }
    },
  };
}

/** A new one goes last until the next download sorts it. */
export const withItem = <T extends Item>(items: T[], item: T): T[] =>
  items.some(({ id }) => id === item.id) ? items.map((other) => (other.id === item.id ? item : other)) : [...items, item];

export const withDeleted = <T extends Item>(items: T[], id: string): T[] =>
  items.map((item) => (item.id === id ? { ...item, deleted: true } : item));
