import type { CreateExpenseRequest, Expense, MonthExpensesResponse, UpdateExpenseRequest } from '@expenses/contracts';
import type { FastifyPluginAsync, preValidationAsyncHookHandler } from 'fastify';

import { idParams, uuid } from '../../schemas.js';
import type { CardStore } from '../cards/store.js';
import type { CategoryStore } from '../categories/store.js';
import type { ExpenseStore } from './store.js';

// The rules for the fields the owner chooses, shared by creation and updates.
const expenseFields = {
  amountCents: { type: 'integer', minimum: 1, maximum: 99_999_999 },
  // Optional. In a creation, leaving it out means PEN, and in an update it keeps the current one.
  currency: { type: 'string', enum: ['PEN', 'USD'] },
  // PostgreSQL cannot store NUL, and lone surrogates would not be read back as sent.
  description: { type: 'string', minLength: 1, maxLength: 200, pattern: '^[^\\u0000\\uD800-\\uDFFF]*$' },
  // PostgreSQL has no year zero.
  spentOn: { type: 'string', format: 'date', pattern: '^(?!0000)' },
  // Optional. In an update, leaving it out keeps the current category and null removes it.
  categoryId: { type: ['string', 'null'], pattern: uuid.pattern },
  // Optional. In an update, leaving it out keeps the current card and null means direct payment.
  cardId: { type: ['string', 'null'], pattern: uuid.pattern },
} as const;

const createBody = {
  type: 'object',
  required: ['id', 'amountCents', 'description', 'spentOn'],
  additionalProperties: false,
  properties: { id: uuid, ...expenseFields },
} as const;

const updateBody = {
  type: 'object',
  required: ['amountCents', 'description', 'spentOn'],
  additionalProperties: false,
  properties: expenseFields,
} as const;

const monthQuery = {
  type: 'object',
  required: ['month'],
  properties: {
    month: { type: 'string', pattern: '^(?!0000)\\d{4}-(0[1-9]|1[0-2])$' },
  },
} as const;

// Fastify's validator converts types, so they are checked before it runs. It also trims the
// description first, so the length limits apply to what is stored.
const checkTypes =
  (...strings: string[]): preValidationAsyncHookHandler =>
  async (request, reply) => {
    const body = request.body as Record<string, unknown> | null | undefined;
    if (
      typeof body?.amountCents !== 'number' ||
      typeof body.description !== 'string' ||
      typeof body.spentOn !== 'string' ||
      strings.some((name) => typeof body[name] !== 'string') ||
      (body.currency !== undefined && typeof body.currency !== 'string') ||
      [body.categoryId, body.cardId].some((id) => id !== undefined && id !== null && typeof id !== 'string')
    ) {
      return reply.code(400).send({ message: 'Invalid request' });
    }
    body.description = body.description.trim();
  };

// Larger than any valid expense.
const BODY_LIMIT = 8 * 1024;

type ExpenseRoutesOptions = { expenses: ExpenseStore; categories: CategoryStore; cards: CardStore };

export const expenseRoutes: FastifyPluginAsync<ExpenseRoutesOptions> = async (app, options) => {
  const { expenses, categories, cards } = options;
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.post<{ Body: CreateExpenseRequest }>(
    '/expenses',
    { bodyLimit: BODY_LIMIT, schema: { body: createBody }, preValidation: checkTypes('id') },
    async (request, reply): Promise<Expense | object> => {
      const { amountCents, description, spentOn } = request.body;
      const id = request.body.id.toLowerCase();
      const currency = request.body.currency ?? 'PEN';
      const categoryId = request.body.categoryId?.toLowerCase() ?? null;
      const cardId = request.body.cardId?.toLowerCase() ?? null;
      // A deleted category or card is accepted, because a pending expense may have it.
      if (categoryId && !(await categories.exists(categoryId))) {
        return reply.code(400).send({ message: 'Unknown category' });
      }
      if (cardId && !(await cards.exists(cardId))) return reply.code(400).send({ message: 'Unknown card' });
      const result = await expenses.create({ id, amountCents, currency, description, spentOn, categoryId, cardId });
      if (!result) return reply.code(410).send({ message: 'This expense was deleted' });
      const { created, expense } = result;
      if (created) return reply.code(201).send(expense);

      const same =
        expense.amountCents === amountCents &&
        expense.currency === currency &&
        expense.description === description &&
        expense.spentOn === spentOn &&
        expense.categoryId === categoryId &&
        expense.cardId === cardId;
      return same ? expense : reply.code(409).send({ message: 'This ID belongs to another expense' });
    },
  );

  app.put<{ Params: { id: string }; Body: UpdateExpenseRequest }>(
    '/expenses/:id',
    { bodyLimit: BODY_LIMIT, schema: { params: idParams, body: updateBody }, preValidation: checkTypes() },
    async (request, reply): Promise<Expense | object> => {
      const categoryId = request.body.categoryId && request.body.categoryId.toLowerCase();
      if (categoryId && !(await categories.exists(categoryId))) {
        return reply.code(400).send({ message: 'Unknown category' });
      }
      const cardId = request.body.cardId && request.body.cardId.toLowerCase();
      if (cardId && !(await cards.exists(cardId))) return reply.code(400).send({ message: 'Unknown card' });
      const expense = await expenses.update(request.params.id.toLowerCase(), { ...request.body, categoryId, cardId });
      return expense ?? reply.code(404).send({ message: 'Expense not found' });
    },
  );

  app.delete<{ Params: { id: string } }>('/expenses/:id', { schema: { params: idParams } }, async (request, reply) => {
    await expenses.delete(request.params.id.toLowerCase());
    return reply.code(204).send();
  });

  app.get<{ Querystring: { month: string }; Reply: MonthExpensesResponse }>(
    '/expenses',
    { schema: { querystring: monthQuery } },
    async (request) => {
      const { month } = request.query;
      // The totals come from the listed rows, so they always agree.
      const list = await expenses.listMonth(month);
      const totals = { PEN: 0, USD: 0 };
      for (const { currency, amountCents } of list) totals[currency] += amountCents;
      return { month, totalCents: totals.PEN, totals, expenses: list };
    },
  );
};
