import type { MonthExpensesResponse } from '@expenses/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { getMonthExpenses } from '../../api/expenses';
import { useOffline } from '../../offline/offlineContext';
import { useSession } from '../access/SessionProvider';
import { monthOf } from './dates';
import { withConfirmed } from './monthView';

export type MonthState = {
  /** The last successful response, kept when a refresh fails. */
  data?: MonthExpensesResponse;
  failed: boolean;
  loading: boolean;
};

const INITIAL: MonthState = { failed: false, loading: true };

/** Loads the shown month, and reloads it when the app returns to view. */
export function useMonthExpenses(month: string) {
  const { authorized } = useSession();
  // Each month has its own state, so a late response cannot replace another month.
  const [months, setMonths] = useState<Partial<Record<string, MonthState>>>({});
  // The latest request per month. Older responses for the same month are ignored.
  const latest = useRef(new Map<string, number>());

  const load = useCallback(
    async (target: string) => {
      const request = (latest.current.get(target) ?? 0) + 1;
      latest.current.set(target, request);
      const update = (change: Partial<MonthState>) => {
        if (latest.current.get(target) !== request) return;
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
    [authorized],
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
        if (latest.current.has(target)) void load(target);
      }),
    [subscribeConfirmed, load],
  );

  const seenReconnections = useRef(reconnections);
  useEffect(() => {
    if (seenReconnections.current === reconnections) return;
    seenReconnections.current = reconnections;
    void load(month);
  }, [reconnections, month, load]);

  return { state: months[month] ?? INITIAL, reload: load };
}
