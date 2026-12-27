import type { CategoriesResponse, Category, CategoryRequest } from '@expenses/contracts';
import type { FastifyPluginAsync, preValidationAsyncHookHandler } from 'fastify';

import { idParams } from '../../schemas.js';
import type { CategoryStore } from './store.js';

const nameBody = {
  type: 'object',
  required: ['name'],
  additionalProperties: false,
  properties: {
    // PostgreSQL cannot store NUL, and lone surrogates would not be read back as sent.
    name: { type: 'string', minLength: 1, maxLength: 40, pattern: '^[^\\u0000\\uD800-\\uDFFF]*$' },
  },
} as const;

// Runs before Fastify's validator, which converts types. Trimming first applies the length
// limits to what is stored.
const checkName: preValidationAsyncHookHandler = async (request, reply) => {
  const body = request.body as Record<string, unknown> | null | undefined;
  if (typeof body?.name !== 'string') return reply.code(400).send({ message: 'Invalid request' });
  body.name = body.name.trim();
};

const nameRoute = { bodyLimit: 1024, preValidation: checkName };

export const categoryRoutes: FastifyPluginAsync<{ categories: CategoryStore }> = async (app, { categories }) => {
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.get<{ Reply: CategoriesResponse }>('/categories', async () => ({ categories: await categories.list() }));

  app.post<{ Body: CategoryRequest }>(
    '/categories',
    { ...nameRoute, schema: { body: nameBody } },
    async (request, reply): Promise<Category | object> => {
      const category = await categories.create(request.body.name);
      if (!category) return reply.code(409).send({ message: 'This name is taken', conflict: 'active' });
      return reply.code(201).send(category);
    },
  );

  app.put<{ Params: { id: string }; Body: CategoryRequest }>(
    '/categories/:id',
    { ...nameRoute, schema: { params: idParams, body: nameBody } },
    async (request, reply): Promise<Category | object> => {
      const result = await categories.rename(request.params.id.toLowerCase(), request.body.name);
      if (!result) return reply.code(404).send({ message: 'Category not found' });
      if ('taken' in result) return reply.code(409).send({ message: 'This name is taken', conflict: result.taken });
      return result;
    },
  );

  app.delete<{ Params: { id: string } }>('/categories/:id', { schema: { params: idParams } }, async (request, reply) => {
    await categories.delete(request.params.id.toLowerCase());
    return reply.code(204).send();
  });
};
