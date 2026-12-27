import type { MonthExpensesResponse } from '@expenses/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { getMonthExpenses } from '../../api/expenses';
import { useOffline } from '../../offline/offlineContext';
import { useSession } from '../access/SessionProvider';
import { useCards } from '../cards/CardsProvider';
import { monthOf } from './dates';
import { savedCopies, withConfirmed } from './monthView';
import { createRequestTracker } from './requestTracker';

export type MonthState = {
  /** The last successful response, kept when a refresh fails. */
  data?: MonthExpensesResponse;
  failed: boolean;
  loading: boolean;
};

const INITIAL: MonthState = { failed: false, loading: true };

/**
 * Loads the shown month, and reloads it when the app returns to view. `keepCopies` leaves local
 * copies alone while one is being reviewed.
 */
export function useMonthExpenses(month: string, keepCopies = false) {
  const { authorized } = useSession();
  // Each month has its own state, so a late response cannot replace another month.
  const [months, setMonths] = useState<Partial<Record<string, MonthState>>>({});
  // Older responses for a month, or from before a change, are ignored.
  const [requests] = useState(createRequestTracker);

  const load = useCallback(
    async (target: string) => {
      const isLatest = requests.start(target);
      const update = (change: Partial<MonthState>) => {
        if (!isLatest()) return;
        setMonths((all) => ({ ...all, [target]: { ...(all[target] ?? INITIAL), ...change } }));
      };

      update({ loading: true });
      try {
        const data = await authorized((token) => getMonthExpenses(target, token));
        update({ data, failed: false, loading: false });
      } catch {
        update({ failed: true, loading: false });
      }
    },
    [authorized, requests],
  );

  /**
   * Called after expenses may have changed, before loading again. Drops what was loaded and the
   * responses still on their way. `keep` names a month whose data stays until it is replaced.
   */
  const forget = useCallback(
    (keep?: string) => {
      requests.outdateAll();
      setMonths((all) => (keep && all[keep] ? { [keep]: all[keep] } : {}));
    },
    [requests],
  );

  useEffect(() => {
    void load(month);
    // In a browser, this reports changes of the tab's visibility.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load(month);
    });
    return () => subscription.remove();
  }, [month, load]);

  const offline = useOffline();
  const subscribeConfirmed = offline?.subscribeConfirmed;
  const reconnections = offline?.reconnections ?? 0;

  // A confirmed expense moves to the synchronized list at once, and its month is loaded again.
  useEffect(
    () =>
      subscribeConfirmed?.((expense) => {
        const target = monthOf(expense.spentOn);
        setMonths((all) => {
          const state = all[target];
          return state?.data ? { ...all, [target]: { ...state, data: withConfirmed(state.data, expense) } } : all;
        });
        if (requests.has(target)) void load(target);
      }),
    [subscribeConfirmed, load, requests],
  );

  const subscribeDeleted = offline?.subscribeDeleted;
  useEffect(
    () =>
      subscribeDeleted?.(() => {
        forget(month);
        void load(month);
      }),
    [subscribeDeleted, forget, load, month],
  );

  const seenReconnections = useRef(reconnections);
  useEffect(() => {
    if (seenReconnections.current === reconnections) return;
    seenReconnections.current = reconnections;
    void load(month);
  }, [reconnections, month, load]);

  // A changed card moves the payment dates of any month, which only the API computes.
  const { revision } = useCards();
  const seenRevision = useRef(revision);
  useEffect(() => {
    if (seenRevision.current === revision) return;
    seenRevision.current = revision;
    forget(month);
    void load(month);
  }, [revision, month, forget, load]);

  const state = months[month] ?? INITIAL;

  // Removes local copies that the list shows are already saved.
  const local = offline?.expenses;
  const remove = offline?.remove;
  useEffect(() => {
    if (keepCopies || !state.data || !local) return;
    for (const copy of savedCopies(state.data, local)) void remove?.(copy).catch(() => {});
  }, [keepCopies, state.data, local]);

  return { state, reload: load, forget };
}
