import type { Expense } from '@expenses/contracts';
import * as Network from 'expo-network';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { createExpense } from '../api/expenses';
import { useSession } from '../features/access/SessionProvider';
import { openDatabase } from './database';
import { OfflineContext } from './offlineContext';
import { openPendingStore, type PendingStore } from './store';
import { createSyncRunner } from './sync';
import type { LocalExpense, PendingExpense } from './types';

let opened: Promise<PendingStore> | null = null;

function openStore(): Promise<PendingStore> {
  opened ??= openDatabase()
    .then(openPendingStore)
    .catch((error: unknown) => {
      opened = null;
      throw error;
    });
  return opened;
}

/** Android: keeps the pending expenses and sends them while there is a session. */
export function OfflineProvider({ children }: { children: ReactNode }) {
  const { status, authorized } = useSession();
  const [expenses, setExpenses] = useState<PendingExpense[] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [reconnections, setReconnections] = useState(0);
  const listeners = useRef(new Set<(expense: Expense) => void>());
  const deletedListeners = useRef(new Set<() => void>());
  const reads = useRef(0);

  const refresh = useCallback(async () => {
    const read = ++reads.current;
    try {
      const list = await (await openStore()).list();
      if (read !== reads.current) return;
      setExpenses(list);
      setReadFailed(false);
    } catch {
      if (read === reads.current) setReadFailed(true);
    }
  }, []);

  const [runner] = useState(() =>
    createSyncRunner({
      store: openStore,
      onChange: () => void refresh(),
      onConfirmed: (expense) => listeners.current.forEach((listener) => listener(expense)),
      onDeleted: () => deletedListeners.current.forEach((listener) => listener()),
    }),
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    void runner.start(({ id, amountCents, currency, description, spentOn, categoryId, cardId }) =>
      authorized((token) => {
        // The session is ending. Without a status, the expense just stays pending.
        if (!token) throw new Error('No session');
        return createExpense({ id, amountCents, currency, description, spentOn, categoryId, cardId }, token);
      }),
    );
    return () => runner.stop();
  }, [status, authorized, runner]);

  useEffect(() => {
    const appState = AppState.addEventListener('change', (state) => {
      runner.setForeground(state === 'active');
      if (state === 'active') void refresh();
    });

    let last: string | undefined;
    const network = Network.addNetworkStateListener(({ isConnected, isInternetReachable, type }) => {
      const current = `${isConnected} ${isInternetReachable} ${type}`;
      if (current === last) return;
      last = current;
      // The API may be on the local network, so internet access is not required.
      if (isConnected === false) return;
      runner.reconnect();
      setReconnections((count) => count + 1);
    });

    return () => {
      appState.remove();
      network.remove();
    };
  }, [runner, refresh]);

  // Writes, shows the result, and only then lets the runner send it.
  async function write<T>(change: (store: PendingStore) => Promise<T>): Promise<T> {
    const result = await change(await openStore());
    await refresh();
    void runner.trigger();
    return result;
  }

  const subscribeConfirmed = useCallback((listener: (expense: Expense) => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const subscribeDeleted = useCallback((listener: () => void) => {
    deletedListeners.current.add(listener);
    return () => {
      deletedListeners.current.delete(listener);
    };
  }, []);

  return (
    <OfflineContext
      value={{
        expenses,
        readFailed,
        reconnections,
        add: (expense: LocalExpense) =>
          write((store) =>
            store.add({
              ...expense,
              categoryId: expense.categoryId ?? null,
              cardId: expense.cardId ?? null,
              createdAt: new Date().toISOString(),
            }),
          ),
        correct: (expense) => write((store) => store.correct(expense)),
        revise: (expense) => write((store) => store.revise(expense)),
        discard: (id) => write((store) => store.discard(id)),
        remove: (expense) => write((store) => store.confirm(expense)),
        get: async (id) => (await openStore()).get(id),
        count: async () => (await (await openStore()).list()).length,
        readCategories: async () => (await openStore()).readCategories(),
        saveCategories: async (categories) => (await openStore()).saveCategories(categories),
        readCards: async () => (await openStore()).readCards(),
        saveCards: async (cards) => (await openStore()).saveCards(cards),
        hold: runner.hold,
        subscribeConfirmed,
        subscribeDeleted,
      }}
    >
      {children}
    </OfflineContext>
  );
}
