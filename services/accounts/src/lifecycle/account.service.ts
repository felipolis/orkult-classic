import { Injectable } from '@nestjs/common';
import type { Language } from '@orkult/contracts/account-rules';
import { type Account, LogInDenial } from '@orkult/contracts/accounts';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { LogInService } from '../log-in/log-in.service.js';

@Injectable()
export class AccountService {
  constructor(
    private readonly pool: Pool,
    private readonly logIn: LogInService,
  ) {}

  async get(userId: string): Promise<Account | undefined> {
    const { rows } = await this.pool.query<Account>(
      'SELECT id AS "userId", email, language FROM users WHERE id = $1',
      [userId],
    );
    return rows[0];
  }

  async setLanguage(userId: string, language: Language): Promise<void> {
    await this.pool.query('UPDATE users SET language = $2 WHERE id = $1', [userId, language]);
  }

  /** Erases the account and what hangs from it, and tells the other services to do the same. */
  async delete(
    userId: string,
    password: string,
    clientAddress: string,
  ): Promise<'erased' | LogInDenial> {
    const { rows } = await this.pool.query<{ email: string }>(
      'SELECT email FROM users WHERE id = $1',
      [userId],
    );
    const email = rows[0]?.email;
    // Asked twice at once: the other request has already erased it.
    if (!email) return 'erased';

    const member = await this.logIn.identify({ email, password, clientAddress });
    if (typeof member !== 'object') return member;

    return inTransaction(this.pool, async (transaction) => {
      // An old sign-up link would bring the account back. Links come before the account here and
      // in the confirmation, so the two wait for each other instead of crossing.
      await transaction.query('DELETE FROM sign_ups WHERE email = $1', [email]);
      const { rowCount } = await transaction.query(
        'DELETE FROM users WHERE id = $1 AND password_hash = $2',
        [userId, member.passwordHash],
      );
      if (!rowCount) {
        // Either another request erased it, or the password has just changed.
        const left = await transaction.query('SELECT FROM users WHERE id = $1', [userId]);
        return left.rowCount ? LogInDenial.LOG_IN_DENIAL_WRONG_EMAIL_OR_PASSWORD : 'erased';
      }
      await announce(transaction, {
        topic: 'accounts',
        key: userId,
        payload: AccountEvent.encode({
          event: { $case: 'deleted', value: { userId } },
        }).finish(),
      });
      return 'erased';
    });
  }
}
