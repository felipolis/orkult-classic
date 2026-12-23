import { Injectable } from '@nestjs/common';
import type { Language } from '@orkult/contracts/account-rules';
import { type Account, LogInDenial } from '@orkult/contracts/accounts';
import { Pool } from 'pg';
import { type AccountRow, accountOf, SELECT_ACCOUNT } from '../contact/account-row.js';
import { LogInService } from '../log-in/log-in.service.js';
import { Departures } from './departures.js';

@Injectable()
export class AccountService {
  constructor(
    private readonly pool: Pool,
    private readonly logIn: LogInService,
    private readonly departures: Departures,
  ) {}

  async get(userId: string): Promise<Account | undefined> {
    const { rows } = await this.pool.query<AccountRow>(
      `SELECT ${SELECT_ACCOUNT} FROM users WHERE id = $1`,
      [userId],
    );
    return accountOf(rows[0]);
  }

  async setLanguage(userId: string, language: Language): Promise<void> {
    await this.pool.query('UPDATE users SET language = $2 WHERE id = $1', [userId, language]);
  }

  async setSafetyFilter(userId: string, on: boolean): Promise<void> {
    await this.pool.query('UPDATE users SET safety_filter = $2 WHERE id = $1', [userId, on]);
  }

  /**
   * Erases the account and what hangs from it, and tells the other services to do the same. A
   * removed account cannot: what it left is kept for the law until its time is over.
   */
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
    if (member.removed) return LogInDenial.LOG_IN_DENIAL_REMOVED;

    return this.departures.leave(userId, email, member.passwordHash);
  }
}
