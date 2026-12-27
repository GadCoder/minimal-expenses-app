import type { CreateExpenseRequest, Expense, MonthExpensesResponse, UpdateExpenseRequest } from '@expenses/contracts';

import { ApiError, apiRequest } from './client';

export async function getMonthExpenses(month: string, token?: string): Promise<MonthExpensesResponse> {
  const response = (await apiRequest(`/expenses?month=${month}`, { token })) as Partial<MonthExpensesResponse>;
  if (response?.month !== month || !response.totals || !Array.isArray(response.expenses)) throw new ApiError(null);
  return response as MonthExpensesResponse;
}

export async function createExpense(body: CreateExpenseRequest, token?: string): Promise<Expense> {
  const response = (await apiRequest('/expenses', { method: 'POST', body, token })) as Partial<Expense>;
  if (response?.id !== body.id.toLowerCase()) throw new ApiError(null);
  return response as Expense;
}

export async function updateExpense(id: string, body: UpdateExpenseRequest, token?: string): Promise<Expense> {
  const { amountCents, currency, description, spentOn, categoryId, cardId } = body;
  const response = (await apiRequest(`/expenses/${id}`, {
    method: 'PUT',
    body: { amountCents, currency, description, spentOn, categoryId, cardId },
    token,
  })) as Partial<Expense>;
  if (response?.id !== id.toLowerCase()) throw new ApiError(null);
  return response as Expense;
}

export async function deleteExpense(id: string, token?: string): Promise<void> {
  await apiRequest(`/expenses/${id}`, { method: 'DELETE', token });
}
