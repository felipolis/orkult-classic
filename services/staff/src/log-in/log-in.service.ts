import { Injectable } from '@nestjs/common';
import {
  LogInDenial,
  type LogInRequest,
  type OpenedSession,
  RecordStep,
} from '@orkult/contracts/staff';
import { inFuture, inTransaction, isPasswordRight, Limits } from '@orkult/service-kit';
import { Pool } from 'pg';
import { Sealed } from '../codes/sealed.js';
import { acceptedStep } from '../codes/totp.js';
import { requestEmail } from '../emails/request-email.js';
import { NOTICE_MS } from '../lifecycle/lifetimes.js';
import { HAS_ACCESS } from '../members/member-row.js';
import { record } from '../record/record.service.js';
import { openSession } from '../sessions/sessions.service.js';
import {
  ATTEMPTS_FROM_ANYWHERE,
  ATTEMPTS_FROM_ONE_PLACE,
  CODES,
  WRONG_CODE_EMAILS,
} from './limits.js';

@Injectable()
export class LogInService {
  constructor(
    private readonly pool: Pool,
    private readonly limits: Limits,
    private readonly sealed: Sealed,
  ) {}

  /** Takes as long when there is no such e-mail, and never says which of the three was wrong. */
  async logIn(attempt: LogInRequest): Promise<OpenedSession | LogInDenial> {
    const { email, password, clientAddress } = attempt;
    const fromHere = await this.limits.allows(ATTEMPTS_FROM_ONE_PLACE, email, clientAddress);
    if (!fromHere || !(await this.limits.allows(ATTEMPTS_FROM_ANYWHERE, email))) {
      return LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS;
    }

    const { rows } = await this.pool.query<{ id: string; passwordHash: string }>(
      `SELECT id, password_hash AS "passwordHash" FROM members WHERE email = $1 AND ${HAS_ACCESS}`,
      [email],
    );
    const member = rows[0];
    if (!(await isPasswordRight(password, member?.passwordHash)) || !member) {
      return LogInDenial.LOG_IN_DENIAL_WRONG;
    }
    if (!(await this.limits.allows(CODES, member.id))) {
      return LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS;
    }

    const session = await this.withCode(member.id, member.passwordHash, attempt);
    if (!session) return LogInDenial.LOG_IN_DENIAL_WRONG;
    await this.limits.forget(ATTEMPTS_FROM_ONE_PLACE, email, clientAddress);
    await this.limits.forget(CODES, member.id);
    return session;
  }

  /**
   * The person stays locked while the code is spent: the same one, sent twice at once, opens
   * one session. The access may have changed while the password was being checked.
   */
  private async withCode(
    staffId: string,
    passwordHash: string,
    { email, code, clientAddress }: LogInRequest,
  ): Promise<OpenedSession | undefined> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ codeKey: Buffer; lastStep: string }>(
        `SELECT code_key AS "codeKey", last_code_step AS "lastStep" FROM members
         WHERE id = $1 AND password_hash = $2 AND ${HAS_ACCESS} FOR UPDATE`,
        [staffId, passwordHash],
      );
      const member = rows[0];
      if (!member) return undefined;
      const key = this.sealed.open(member.codeKey, staffId);
      const step = acceptedStep(key, code, Number(member.lastStep));
      if (step === undefined) {
        await record(transaction, {
          step: RecordStep.RECORD_STEP_WRONG_CODE,
          staffId,
          clientAddress,
        });
        if (await this.limits.allows(WRONG_CODE_EMAILS, staffId)) {
          await requestEmail(transaction, {
            to: email,
            expiresAt: inFuture(NOTICE_MS),
            email: { $case: 'staffWrongCode', value: { clientAddress } },
          });
        }
        return undefined;
      }
      await transaction.query('UPDATE members SET last_code_step = $2 WHERE id = $1', [
        staffId,
        step,
      ]);
      await record(transaction, {
        step: RecordStep.RECORD_STEP_LOGGED_IN,
        staffId,
        clientAddress,
      });
      return openSession(transaction, staffId);
    });
  }
}
