import type { CreateExpenseRequest, Expense, MonthExpensesResponse } from '@expenses/contracts';

import { ApiError, apiRequest } from './client';

export async function getMonthExpenses(month: string, token?: string): Promise<MonthExpensesResponse> {
  const response = (await apiRequest(`/expenses?month=${month}`, { token })) as Partial<MonthExpensesResponse>;
  if (response?.month !== month || !Array.isArray(response.expenses)) throw new ApiError(null);
  return response as MonthExpensesResponse;
}

export async function createExpense(body: CreateExpenseRequest, token?: string): Promise<Expense> {
  const response = (await apiRequest('/expenses', { method: 'POST', body, token })) as Partial<Expense>;
  if (response?.id !== body.id.toLowerCase()) throw new ApiError(null);
  return response as Expense;
}
