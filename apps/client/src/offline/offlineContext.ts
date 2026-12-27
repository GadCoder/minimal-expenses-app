import type { Category, CreateExpenseRequest, Expense } from '@expenses/contracts';
import { createContext, use } from 'react';

import type { PendingExpense } from './types';

export type Offline = {
  /** Null until they are read from the device. */
  expenses: PendingExpense[] | null;
  readFailed: boolean;
  /** Grows each time the device connects again. */
  reconnections: number;
  /** Resolve once the expense is written to the device, and send it afterwards. */
  add: (expense: CreateExpenseRequest) => Promise<void>;
  correct: (expense: CreateExpenseRequest) => Promise<boolean>;
  /** Changes a rejected expense without sending it. */
  revise: (expense: CreateExpenseRequest) => Promise<boolean>;
  discard: (id: string) => Promise<void>;
  /** Removes the local copy, only if it still holds exactly this data. */
  remove: (expense: CreateExpenseRequest) => Promise<void>;
  get: (id: string) => Promise<PendingExpense | null>;
  count: () => Promise<number>;
  /** The categories kept on the device, or null if none were downloaded yet. */
  readCategories: () => Promise<Category[] | null>;
  saveCategories: (categories: Category[]) => Promise<void>;
  hold: (id: string) => { waiting: boolean; ready: Promise<void>; release: () => void };
  subscribeConfirmed: (listener: (expense: Expense) => void) => () => void;
  /** Reports pending expenses that turned out to be deleted. */
  subscribeDeleted: (listener: () => void) => () => void;
};

export const OfflineContext = createContext<Offline | null>(null);

/** Null on web, which has no offline support. */
export const useOffline = () => use(OfflineContext);
