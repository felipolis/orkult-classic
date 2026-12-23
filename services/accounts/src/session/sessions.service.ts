import { Injectable } from '@nestjs/common';
import type { Account, OpenedSession } from '@orkult/contracts/accounts';
import { createToken, hashOf, inFuture } from '@orkult/service-kit';
import { Pool } from 'pg';
import { type AccountRow, accountOf, SELECT_ACCOUNT } from '../contact/account-row.js';
import { REMEMBERED_SESSION_MS, SESSION_MS } from '../secrets/lifetimes.js';

/**
 * Suspending or removing someone also closes their sessions, in the same transaction; this is
 * the second lock, for a session opened at that very moment.
 */
export const IN_GOOD_STANDING =
  'removed_at IS NULL AND (suspended_until IS NULL OR suspended_until <= now())';

@Injectable()
export class SessionsService {
  constructor(private readonly pool: Pool) {}

  /**
   * Opens a session for whoever got this password right. It may have changed, or the account
   * gone, been suspended or removed, while it was being checked: FOR SHARE waits for a change in
   * progress, so no session is born from an old password or into a closed account.
   */
  async open(
    email: string,
    passwordHash: string,
    remember: boolean,
    clientAddress: string,
  ): Promise<OpenedSession | undefined> {
    const { token, hash } = createToken();
    const expiresAt = inFuture(remember ? REMEMBERED_SESSION_MS : SESSION_MS);
    const { rows } = await this.pool.query<{ language: string }>(
      `WITH member AS (
         SELECT id, language FROM users
         WHERE email = $1 AND password_hash = $2 AND ${IN_GOOD_STANDING}
         FOR SHARE
       ), opened AS (
         INSERT INTO sessions (token_hash, user_id, expires_at) SELECT $3, id, $4 FROM member
       ), logged AS (
         INSERT INTO sign_ins (user_id, client_address) SELECT id, $5 FROM member
       )
       SELECT language FROM member`,
      [email, passwordHash, hash, expiresAt, clientAddress],
    );
    return rows[0] && { token, expiresAt, language: rows[0].language };
  }

  async whose(token: string): Promise<Account | undefined> {
    const { rows } = await this.pool.query<AccountRow>(
      `SELECT ${SELECT_ACCOUNT}
       FROM sessions
       JOIN users ON users.id = user_id
       WHERE sessions.token_hash = $1 AND expires_at > now() AND ${IN_GOOD_STANDING}`,
      [hashOf(token)],
    );
    return accountOf(rows[0]);
  }

  async close(token: string): Promise<void> {
    await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashOf(token)]);
  }
}
