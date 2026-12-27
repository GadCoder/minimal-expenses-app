// Sends pending expenses to the API, one at a time and oldest first. Free of React Native
// imports, so it runs in Node tests.
import type { Expense } from '@expenses/contracts';

import type { PendingStore } from './store';
import type { PendingExpense, Rejection } from './types';

export type SendFailure =
  | { type: 'rejected'; reason: Rejection }
  | { type: 'deleted' }
  | { type: 'unauthorized' }
  | { type: 'retry'; afterMs?: number };

/** Reads the HTTP status of an `ApiError`. Anything unknown leaves the expense pending. */
export function classifyFailure(error: unknown): SendFailure {
  const { status, retryAfterSeconds } = (error ?? {}) as { status?: unknown; retryAfterSeconds?: number };
  if (status === 400) return { type: 'rejected', reason: 'invalid' };
  if (status === 409) return { type: 'rejected', reason: 'conflict' };
  if (status === 410) return { type: 'deleted' };
  if (status === 401) return { type: 'unauthorized' };
  return { type: 'retry', afterMs: retryAfterSeconds === undefined ? undefined : retryAfterSeconds * 1000 };
}

/** Waits between retries. The last one repeats while the app is in use. */
export const RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000, 120_000, 300_000];

/** Resolves only when the API confirms the expense with the matching ID. */
export type Send = (expense: PendingExpense) => Promise<Expense>;

type SyncOptions = {
  store: () => Promise<PendingStore>;
  /** The stored expenses changed. */
  onChange: () => void;
  onConfirmed: (expense: Expense) => void;
  /** The API says an expense that was pending has been deleted. */
  onDeleted: () => void;
  /** Runs a callback later and returns a way to cancel it. */
  schedule?: (callback: () => void, ms: number) => () => void;
};

export type SyncRunner = ReturnType<typeof createSyncRunner>;

export function createSyncRunner({
  store,
  onChange,
  onConfirmed,
  onDeleted,
  schedule = scheduleTimeout,
}: SyncOptions) {
  // Undefined while there is no session. The epoch changes with every new or ended one.
  let send: Send | undefined;
  let epoch = 0;
  let running: Promise<void> | null = null;
  let again = false;
  let foreground = true;
  let failures = 0;
  let cancelRetry: (() => void) | null = null;
  // Both live only in memory, so closing the app cannot leave an expense stuck.
  const held = new Map<string, number>();
  const sending = new Map<string, Promise<void>>();

  function clearRetry() {
    cancelRetry?.();
    cancelRetry = null;
  }

  async function pass(started: number): Promise<SendFailure | null> {
    const pending = await store();
    for (const { id, status } of await pending.list()) {
      if (epoch !== started || !send) break;
      if (status !== 'pending' || held.has(id)) continue;

      // Marked before any wait, so an edit that starts now waits for this request.
      let finished!: () => void;
      sending.set(id, new Promise<void>((resolve) => (finished = resolve)));
      try {
        // It may have been corrected or discarded since the list was read.
        const expense = await pending.get(id);
        if (epoch !== started || !send) break;
        if (expense?.status !== 'pending') continue;

        let saved: Expense;
        try {
          saved = await send(expense);
        } catch (error) {
          const failure = classifyFailure(error);
          if (failure.type === 'deleted') {
            // Only the owner deletes, so the copy goes too. A newer correction stays and is
            // removed when it gets the same answer.
            await pending.confirm(expense);
            onDeleted();
            onChange();
            continue;
          }
          if (failure.type !== 'rejected') return failure;
          await pending.reject(expense, failure.reason);
          onChange();
          continue;
        }
        await pending.confirm(expense);
        // Listed as synchronized before it stops being listed as pending.
        onConfirmed(saved);
        onChange();
      } finally {
        sending.delete(id);
        finished();
      }
    }
    return null;
  }

  async function drain() {
    for (;;) {
      again = false;
      if (!send) return;
      const started = epoch;
      let failure: SendFailure | null;
      try {
        failure = await pass(started);
      } catch {
        // The device storage failed.
        failure = { type: 'retry' };
      }

      // A session that started meanwhile gets its own pass, whatever happened to the old one.
      if (epoch !== started) continue;
      if (failure?.type === 'unauthorized') {
        // Never use a rejected token again.
        send = undefined;
        return;
      }
      if (again) continue;
      if (!failure) {
        failures = 0;
      } else if (failure.type === 'retry' && foreground) {
        const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)]!;
        failures += 1;
        cancelRetry = schedule(() => void trigger(), Math.max(delay, failure.afterMs ?? 0));
      }
      return;
    }
  }

  /** Starts a run, or asks the current one to look again. Resolves when the run ends. */
  function trigger(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    if (!send) return Promise.resolve();
    clearRetry();
    running = drain().finally(() => {
      running = null;
      // A trigger can arrive after the loop ended and before this callback.
      if (again) void trigger();
    });
    return running;
  }

  return {
    trigger,

    start(sessionSend: Send) {
      epoch += 1;
      send = sessionSend;
      failures = 0;
      return trigger();
    },

    stop() {
      epoch += 1;
      send = undefined;
      clearRetry();
    },

    /** Retries only happen while the app is in use. */
    setForeground(active: boolean) {
      foreground = active;
      if (!active) return clearRetry();
      failures = 0;
      void trigger();
    },

    /** The device connected again. */
    reconnect() {
      failures = 0;
      void trigger();
    },

    /**
     * Keeps an expense from being sent while it is edited. `ready` resolves when no request
     * for it is in flight; only then is it safe to read and change it.
     */
    hold(id: string) {
      held.set(id, (held.get(id) ?? 0) + 1);
      let released = false;
      const request = sending.get(id);
      return {
        /** A request for the expense is in flight. */
        waiting: request !== undefined,
        ready: request ?? Promise.resolve(),
        release() {
          if (released) return;
          released = true;
          const count = held.get(id)! - 1;
          if (count > 0) held.set(id, count);
          else held.delete(id);
          void trigger();
        },
      };
    },
  };
}

function scheduleTimeout(callback: () => void, ms: number) {
  const timer = setTimeout(callback, ms);
  return () => clearTimeout(timer);
}
