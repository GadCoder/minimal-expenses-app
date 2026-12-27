import type { CreateExpenseRequest, Currency } from '@expenses/contracts';

/** Why the API refused an expense: invalid data (400), or an ID it already has with other data (409). */
export type Rejection = 'invalid' | 'conflict';

/** What the device writes and sends. Unlike in a request, the currency is never left out. */
export type LocalExpense = CreateExpenseRequest & { currency: Currency };

/** An expense stored on the device that the API has not confirmed. */
export type PendingExpense = LocalExpense & {
  categoryId: string | null;
  cardId: string | null;
  createdAt: string;
  status: 'pending' | 'rejected';
  rejection: Rejection | null;
};

export type NewPendingExpense = LocalExpense & { categoryId: string | null; cardId: string | null; createdAt: string };
