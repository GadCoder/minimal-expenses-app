import { createHash, randomBytes } from 'node:crypto';

import type { SessionClient } from '@expenses/contracts';
import type { Pool } from 'pg';

export const SESSION_DAYS = 90;

export type Session = {
  tokenHash: Buffer;
  expiresAt: Date;
};

export type SessionStore = ReturnType<typeof createSessionStore>;

const sha256 = (value: string) => createHash('sha256').update(value).digest();

export function createSessionStore(database: Pool, ownerPasswordHash: string) {
  // Sessions only match the password hash they were created with.
  const fingerprint = sha256(ownerPasswordHash);

  return {
    async create(client: SessionClient): Promise<Session & { token: string }> {
      const token = randomBytes(32).toString('base64url');
      const tokenHash = sha256(token);
      const { rows } = await database.query<{ expires_at: Date }>(
        `INSERT INTO sessions (token_hash, password_fingerprint, client, expires_at)
         VALUES ($1, $2, $3, now() + make_interval(days => $4))
         RETURNING expires_at`,
        [tokenHash, fingerprint, client, SESSION_DAYS],
      );
      return { token, tokenHash, expiresAt: rows[0]!.expires_at };
    },

    // Returns the live session for a token, extending it at most once a day.
    async use(token: string): Promise<(Session & { renewed: boolean }) | null> {
      const tokenHash = sha256(token);
      const { rows } = await database.query<{ expires_at: Date; stale: boolean }>(
        `SELECT expires_at, renewed_at <= now() - interval '1 day' AS stale
         FROM sessions
         WHERE token_hash = $1 AND password_fingerprint = $2 AND expires_at > now()`,
        [tokenHash, fingerprint],
      );
      const session = rows[0];
      if (!session) return null;
      if (!session.stale) return { tokenHash, expiresAt: session.expires_at, renewed: false };

      const renewal = await database.query<{ expires_at: Date }>(
        `UPDATE sessions
         SET renewed_at = now(), expires_at = now() + make_interval(days => $2)
         WHERE token_hash = $1
         RETURNING expires_at`,
        [tokenHash, SESSION_DAYS],
      );
      // No row means the session was revoked in the meantime.
      const renewed = renewal.rows[0];
      return renewed ? { tokenHash, expiresAt: renewed.expires_at, renewed: true } : null;
    },

    async revoke(tokenHash: Buffer): Promise<void> {
      await database.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
    },

    async deleteExpired(): Promise<void> {
      await database.query('DELETE FROM sessions WHERE expires_at <= now()');
    },
  };
}
