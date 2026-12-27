import type { CreateExpenseRequest } from '@expenses/contracts';

/** Why the API refused an expense: invalid data (400), or an ID it already has with other data (409). */
export type Rejection = 'invalid' | 'conflict';

/** An expense stored on the device that the API has not confirmed. */
export type PendingExpense = CreateExpenseRequest & {
  categoryId: string | null;
  createdAt: string;
  status: 'pending' | 'rejected';
  rejection: Rejection | null;
};

export type NewPendingExpense = CreateExpenseRequest & { categoryId: string | null; createdAt: string };
