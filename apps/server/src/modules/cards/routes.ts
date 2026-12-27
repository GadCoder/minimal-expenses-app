import type { CardFields, CardsResponse, Card, CreateCardRequest } from '@expenses/contracts';
import type { FastifyPluginAsync, preValidationAsyncHookHandler } from 'fastify';

import { idParams, uuid } from '../../schemas.js';
import type { CardStore } from './store.js';

const cardFields = {
  // PostgreSQL cannot store NUL, and lone surrogates would not be read back as sent.
  name: { type: 'string', minLength: 1, maxLength: 40, pattern: '^[^\\u0000\\uD800-\\uDFFF]*$' },
  brand: { type: 'string', enum: ['visa', 'mastercard', 'amex', 'diners', 'other'] },
  // Left out means none. Text, because leading zeros matter.
  lastFour: { type: ['string', 'null'], pattern: '^[0-9]{4}$' },
  closingDay: { type: 'integer', minimum: 1, maximum: 31 },
  paymentDay: { type: 'integer', minimum: 1, maximum: 31 },
} as const;

const required = ['name', 'brand', 'closingDay', 'paymentDay'];
const createBody = {
  type: 'object',
  required: ['id', ...required],
  additionalProperties: false,
  properties: { id: uuid, ...cardFields },
} as const;
const updateBody = { type: 'object', required, additionalProperties: false, properties: cardFields } as const;

// Runs before Fastify's validator, which converts types and drops unknown fields. Anything
// unknown is refused, so a full card number is never accepted. Trimming first applies the
// length limits to what is stored.
const checkBody =
  (properties: object): preValidationAsyncHookHandler =>
  async (request, reply) => {
    const body = request.body as Record<string, unknown> | null | undefined;
    if (
      typeof body?.name !== 'string' ||
      typeof body.brand !== 'string' ||
      typeof body.closingDay !== 'number' ||
      typeof body.paymentDay !== 'number' ||
      (body.lastFour !== undefined && body.lastFour !== null && typeof body.lastFour !== 'string') ||
      ('id' in properties && typeof body.id !== 'string') ||
      Object.keys(body).some((key) => !Object.hasOwn(properties, key))
    ) {
      return reply.code(400).send({ message: 'Invalid request' });
    }
    body.name = body.name.trim();
  };

const BODY_LIMIT = 1024;

export const cardRoutes: FastifyPluginAsync<{ cards: CardStore }> = async (app, { cards }) => {
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.get<{ Reply: CardsResponse }>('/cards', async () => ({ cards: await cards.list() }));

  app.post<{ Body: CreateCardRequest }>(
    '/cards',
    { bodyLimit: BODY_LIMIT, schema: { body: createBody }, preValidation: checkBody(createBody.properties) },
    async (request, reply): Promise<Card | object> => {
      const { id, ...fields } = request.body;
      const { created, card } = await cards.create(id.toLowerCase(), fields);
      if (created) return reply.code(201).send(card);

      // A deleted card with the same data is answered as it is, still deleted.
      const same =
        card.name === fields.name &&
        card.brand === fields.brand &&
        card.lastFour === (fields.lastFour ?? null) &&
        card.closingDay === fields.closingDay &&
        card.paymentDay === fields.paymentDay;
      return same ? card : reply.code(409).send({ message: 'This ID belongs to another card' });
    },
  );

  app.put<{ Params: { id: string }; Body: CardFields }>(
    '/cards/:id',
    {
      bodyLimit: BODY_LIMIT,
      schema: { params: idParams, body: updateBody },
      preValidation: checkBody(updateBody.properties),
    },
    async (request, reply): Promise<Card | object> => {
      const card = await cards.update(request.params.id.toLowerCase(), request.body);
      return card ?? reply.code(404).send({ message: 'Card not found' });
    },
  );

  app.delete<{ Params: { id: string } }>('/cards/:id', { schema: { params: idParams } }, async (request, reply) => {
    await cards.delete(request.params.id.toLowerCase());
    return reply.code(204).send();
  });
};
