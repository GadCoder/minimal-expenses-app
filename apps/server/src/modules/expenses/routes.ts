import type { CreateExpenseRequest, Expense, MonthExpensesResponse } from '@expenses/contracts';
import type { FastifyPluginAsync, preValidationAsyncHookHandler } from 'fastify';

import type { ExpenseStore } from './store.js';

const createBody = {
  type: 'object',
  required: ['id', 'amountCents', 'description', 'spentOn'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', pattern: '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$' },
    amountCents: { type: 'integer', minimum: 1, maximum: 99_999_999 },
    // PostgreSQL cannot store NUL, and lone surrogates would not be read back as sent.
    description: { type: 'string', minLength: 1, maxLength: 200, pattern: '^[^\\u0000\\uD800-\\uDFFF]*$' },
    // PostgreSQL has no year zero.
    spentOn: { type: 'string', format: 'date', pattern: '^(?!0000)' },
  },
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
const checkTypes: preValidationAsyncHookHandler = async (request, reply) => {
  const body = request.body as Record<string, unknown> | null | undefined;
  if (
    typeof body?.id !== 'string' ||
    typeof body.amountCents !== 'number' ||
    typeof body.description !== 'string' ||
    typeof body.spentOn !== 'string'
  ) {
    return reply.code(400).send({ message: 'Invalid request' });
  }
  body.description = body.description.trim();
};

export const expenseRoutes: FastifyPluginAsync<{ expenses: ExpenseStore }> = async (app, { expenses }) => {
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.post<{ Body: CreateExpenseRequest }>(
    '/expenses',
    { bodyLimit: 8 * 1024, schema: { body: createBody }, preValidation: checkTypes },
    async (request, reply): Promise<Expense | object> => {
      const { amountCents, description, spentOn } = request.body;
      const id = request.body.id.toLowerCase();
      const { created, expense } = await expenses.create({ id, amountCents, description, spentOn });
      if (created) return reply.code(201).send(expense);

      const same =
        expense.amountCents === amountCents && expense.description === description && expense.spentOn === spentOn;
      return same ? expense : reply.code(409).send({ message: 'This ID belongs to another expense' });
    },
  );

  app.get<{ Querystring: { month: string }; Reply: MonthExpensesResponse }>(
    '/expenses',
    { schema: { querystring: monthQuery } },
    async (request) => {
      const { month } = request.query;
      // The total comes from the listed rows, so the two always agree.
      const list = await expenses.listMonth(month);
      const totalCents = list.reduce((total, expense) => total + expense.amountCents, 0);
      return { month, totalCents, expenses: list };
    },
  );
};
