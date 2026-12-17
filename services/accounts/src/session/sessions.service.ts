import { Injectable } from '@nestjs/common';
import type { Account, OpenedSession } from '@orkult/contracts/accounts';
import { Pool } from 'pg';
import { inFuture, REMEMBERED_SESSION_MS, SESSION_MS } from '../secrets/lifetimes.js';
import { createToken, hashOf } from '../secrets/token.js';

@Injectable()
export class SessionsService {
  constructor(private readonly pool: Pool) {}

  /**
   * Opens a session for whoever got this password right. It may have changed, or the account
   * gone, while it was being checked: FOR SHARE waits for a change in progress, so no session
   * is born from an old password.
   */
  async open(
    email: string,
    passwordHash: string,
    remember: boolean,
  ): Promise<OpenedSession | undefined> {
    const { token, hash } = createToken();
    const expiresAt = inFuture(remember ? REMEMBERED_SESSION_MS : SESSION_MS);
    const { rows } = await this.pool.query<{ language: string }>(
      `WITH member AS (
         SELECT id, language FROM users WHERE email = $1 AND password_hash = $2 FOR SHARE
       ), opened AS (
         INSERT INTO sessions (token_hash, user_id, expires_at) SELECT $3, id, $4 FROM member
       )
       SELECT language FROM member`,
      [email, passwordHash, hash, expiresAt],
    );
    return rows[0] && { token, expiresAt, language: rows[0].language };
  }

  async whose(token: string): Promise<Account | undefined> {
    const { rows } = await this.pool.query<Account>(
      `SELECT users.id AS "userId", email, language FROM sessions
       JOIN users ON users.id = user_id
       WHERE token_hash = $1 AND expires_at > now()`,
      [hashOf(token)],
    );
    return rows[0];
  }

  async close(token: string): Promise<void> {
    await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashOf(token)]);
  }
}
