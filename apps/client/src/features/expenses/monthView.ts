// What a month shows: the synchronized expenses from the API, if known, together with the
// ones still on the device.
import type { Expense, MonthExpensesResponse } from '@expenses/contracts';

import type { PendingExpense } from '../../offline/types';
import { monthOf } from './dates';
import { isUnchanged } from './failures';

export type MonthRow = {
  key: string;
  id: string;
  amountCents: number;
  description: string;
  spentOn: string;
  createdAt: string;
  /** Missing for synchronized expenses. */
  local?: PendingExpense['status'];
};

export type MonthView = {
  days: { day: string; rows: MonthRow[] }[];
  /** Synchronized expenses only. Undefined while they are unknown. */
  totalCents?: number;
  pendingCount: number;
  pendingCents: number;
};

// The API's order: newest day first, then newest creation.
const newestFirst = (a: MonthRow, b: MonthRow) =>
  b.spentOn.localeCompare(a.spentOn) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

export function monthView(
  month: string,
  data: MonthExpensesResponse | undefined,
  local: readonly PendingExpense[],
): MonthView {
  const synced: MonthRow[] = (data?.expenses ?? []).map((expense) => ({ ...expense, key: expense.id }));
  const listed = new Set(synced.map((row) => row.id));
  const kept: MonthRow[] = local
    // A pending expense the API already lists must not appear twice. A rejected one stays,
    // because the owner still has to review it.
    .filter((expense) => monthOf(expense.spentOn) === month && !(expense.status === 'pending' && listed.has(expense.id)))
    .map((expense) => ({ ...expense, key: `local:${expense.id}`, local: expense.status }));

  const days: MonthView['days'] = [];
  for (const row of [...synced, ...kept].sort(newestFirst)) {
    const last = days.at(-1);
    if (last?.day === row.spentOn) last.rows.push(row);
    else days.push({ day: row.spentOn, rows: [row] });
  }

  const pending = kept.filter((row) => row.local === 'pending');
  return {
    days,
    totalCents: data?.totalCents,
    pendingCount: pending.length,
    pendingCents: pending.reduce((total, row) => total + row.amountCents, 0),
  };
}

/** Adds an expense the API just confirmed, until the month is loaded again. */
export function withConfirmed(data: MonthExpensesResponse, expense: Expense): MonthExpensesResponse {
  if (monthOf(expense.spentOn) !== data.month || data.expenses.some(({ id }) => id === expense.id)) return data;
  return { ...data, totalCents: data.totalCents + expense.amountCents, expenses: [...data.expenses, expense] };
}

/**
 * The local copies the API already holds exactly, so nothing is left to send or review. This
 * happens when a correction was saved but its copy could not be removed.
 */
export function savedCopies(data: MonthExpensesResponse, local: readonly PendingExpense[]): PendingExpense[] {
  return local.filter((copy) =>
    data.expenses.some((expense) => expense.id === copy.id && isUnchanged(expense, copy)),
  );
}
