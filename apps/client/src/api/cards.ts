import type { Card, CardFields, CardsResponse, CreateCardRequest } from '@expenses/contracts';

import { ApiError, apiRequest } from './client';

export async function getCards(token?: string): Promise<Card[]> {
  const response = (await apiRequest('/cards', { token })) as Partial<CardsResponse>;
  if (!Array.isArray(response?.cards)) throw new ApiError(null);
  return response.cards;
}

async function saveCard(method: 'POST' | 'PUT', path: string, body: CardFields, token?: string): Promise<Card> {
  const response = (await apiRequest(path, { method, body, token })) as Partial<Card>;
  if (typeof response?.id !== 'string') throw new ApiError(null);
  return response as Card;
}

/** A repeated request with the same ID creates one card. */
export const createCard = (card: CreateCardRequest, token?: string) => saveCard('POST', '/cards', card, token);

export const updateCard = (id: string, fields: CardFields, token?: string) =>
  saveCard('PUT', `/cards/${id}`, fields, token);

export async function deleteCard(id: string, token?: string): Promise<void> {
  await apiRequest(`/cards/${id}`, { method: 'DELETE', token });
}
