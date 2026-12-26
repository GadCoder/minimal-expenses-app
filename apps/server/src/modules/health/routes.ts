import type { HealthResponse } from '@expenses/contracts';
import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'pg';

export const healthRoutes: FastifyPluginAsync<{ database: Pool }> = async (
  app,
  { database },
) => {
  app.get<{ Reply: HealthResponse }>('/health', { config: { public: true } }, async (request, reply) => {
    try {
      await database.query('SELECT 1');
      return { status: 'ok' };
    } catch (error) {
      request.log.warn({ err: error }, 'Database readiness check failed');
      return reply.code(503).send({ status: 'unavailable' });
    }
  });
};
