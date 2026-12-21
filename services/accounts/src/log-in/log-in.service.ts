import { Injectable } from '@nestjs/common';
import { LogInDenial, type OpenedSession } from '@orkult/contracts/accounts';
import { Pool } from 'pg';
import { Limits, PASSWORDS_FROM_ANYWHERE, PASSWORDS_FROM_ONE_PLACE } from '../limits/limits.js';
import { isPasswordRight } from '../password/password.js';
import { SessionsService } from '../session/sessions.service.js';

export type Attempt = { email: string; password: string; clientAddress: string };

/** Who got the e-mail and password right, and whether the account is open to them. */
export type Member = { passwordHash: string; suspendedUntil: Date | null; removed: boolean };

/** Said only to whoever knows the password: a stranger cannot learn that someone was suspended. */
export type Closed = { suspendedUntil: Date } | LogInDenial.LOG_IN_DENIAL_REMOVED;

@Injectable()
export class LogInService {
  constructor(
    private readonly pool: Pool,
    private readonly limits: Limits,
    private readonly sessions: SessionsService,
  ) {}

  async logIn(attempt: Attempt, remember: boolean): Promise<OpenedSession | LogInDenial | Closed> {
    const member = await this.identify(attempt);
    if (typeof member !== 'object') return member;
    if (member.removed) return LogInDenial.LOG_IN_DENIAL_REMOVED;
    if (member.suspendedUntil && member.suspendedUntil > new Date()) {
      return { suspendedUntil: member.suspendedUntil };
    }

    const session = await this.sessions.open(
      attempt.email,
      member.passwordHash,
      remember,
      attempt.clientAddress,
    );
    return session ?? LogInDenial.LOG_IN_DENIAL_WRONG_EMAIL_OR_PASSWORD;
  }

  /** Whose e-mail and password these are, or why not. Takes as long when there is no such e-mail. */
  async identify({ email, password, clientAddress }: Attempt): Promise<Member | LogInDenial> {
    const fromHere = await this.limits.allows(PASSWORDS_FROM_ONE_PLACE, email, clientAddress);
    if (!fromHere || !(await this.limits.allows(PASSWORDS_FROM_ANYWHERE, email))) {
      return LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS;
    }

    const { rows } = await this.pool.query<Member>(
      `SELECT password_hash AS "passwordHash", suspended_until AS "suspendedUntil",
              removed_at IS NOT NULL AS removed
       FROM users WHERE email = $1`,
      [email],
    );
    const member = rows[0];
    if (!(await isPasswordRight(password, member?.passwordHash)) || !member) {
      return LogInDenial.LOG_IN_DENIAL_WRONG_EMAIL_OR_PASSWORD;
    }
    await this.limits.forget(PASSWORDS_FROM_ONE_PLACE, email, clientAddress);
    return member;
  }
}
