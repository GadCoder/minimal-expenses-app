import type { CategoriesResponse, Category } from '@expenses/contracts';

import { ApiError, apiRequest } from './client';

export async function getCategories(token?: string): Promise<Category[]> {
  const response = (await apiRequest('/categories', { token })) as Partial<CategoriesResponse>;
  if (!Array.isArray(response?.categories)) throw new ApiError(null);
  return response.categories;
}

async function saveCategory(method: 'POST' | 'PUT', path: string, name: string, token?: string): Promise<Category> {
  const response = (await apiRequest(path, { method, body: { name }, token })) as Partial<Category>;
  if (typeof response?.id !== 'string') throw new ApiError(null);
  return response as Category;
}

export const createCategory = (name: string, token?: string) => saveCategory('POST', '/categories', name, token);

export const renameCategory = (id: string, name: string, token?: string) =>
  saveCategory('PUT', `/categories/${id}`, name, token);

export async function deleteCategory(id: string, token?: string): Promise<void> {
  await apiRequest(`/categories/${id}`, { method: 'DELETE', token });
}
