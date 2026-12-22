import { Injectable } from '@nestjs/common';
import {
  type Access,
  type OpenedSession,
  RecordStep,
  type Role,
  TakeAccessDenial,
  type TakeAccessRequest,
} from '@orkult/contracts/staff';
import { hashOf, hashPassword, inFuture, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { toBase32 } from '../codes/base32.js';
import { Sealed } from '../codes/sealed.js';
import { acceptedStep, codeAddress } from '../codes/totp.js';
import { requestEmail } from '../emails/request-email.js';
import { NOTICE_MS } from '../lifecycle/lifetimes.js';
import { isEasyPassword } from '../passwords/easy-password.js';
import { record } from '../record/record.service.js';
import { openSession } from '../sessions/sessions.service.js';

type Link = { memberId: string; email: string; name: string; role: Role; codeKey: Buffer };

/** The link of an invitation or of a new access: it opens until used, replaced or late. */
@Injectable()
export class AccessService {
  constructor(
    private readonly pool: Pool,
    private readonly sealed: Sealed,
  ) {}

  async get(token: string): Promise<Access | undefined> {
    const link = await this.find(token);
    return (
      link && {
        email: link.email,
        name: link.name,
        role: link.role,
        codeKey: toBase32(link.codeKey),
        codeAddress: codeAddress(link.codeKey, link.email),
      }
    );
  }

  /** The code proves the phone is connected before the link is spent. */
  async take(request: TakeAccessRequest): Promise<OpenedSession | TakeAccessDenial> {
    const { token, name, password, code, clientAddress } = request;
    const link = await this.find(token);
    if (!link) return TakeAccessDenial.TAKE_ACCESS_DENIAL_LINK_GONE;
    const { memberId, email, codeKey } = link;
    if (isEasyPassword(password, email, name)) {
      return TakeAccessDenial.TAKE_ACCESS_DENIAL_EASY_PASSWORD;
    }
    const step = acceptedStep(codeKey, code, 0);
    if (step === undefined) return TakeAccessDenial.TAKE_ACCESS_DENIAL_WRONG_CODE;
    const passwordHash = await hashPassword(password);

    return inTransaction(this.pool, async (transaction) => {
      // The person's row comes first, as in all that changes them, so two tabs wait in line.
      await transaction.query('SELECT FROM members WHERE id = $1 FOR UPDATE', [memberId]);
      const { rowCount } = await transaction.query(
        'DELETE FROM access_links WHERE token_hash = $1 AND expires_at > now()',
        [hashOf(token)],
      );
      if (!rowCount) return TakeAccessDenial.TAKE_ACCESS_DENIAL_LINK_GONE;
      await transaction.query(
        `UPDATE members SET name = $2, password_hash = $3, code_key = $4, last_code_step = $5
         WHERE id = $1`,
        [memberId, name, passwordHash, this.sealed.seal(codeKey, memberId), step],
      );
      await record(transaction, {
        step: RecordStep.RECORD_STEP_TOOK_ACCESS,
        staffId: memberId,
        clientAddress,
      });
      await requestEmail(transaction, {
        to: email,
        expiresAt: inFuture(NOTICE_MS),
        email: { $case: 'staffAccessTaken', value: {} },
      });
      return openSession(transaction, memberId);
    });
  }

  private async find(token: string): Promise<Link | undefined> {
    const { rows } = await this.pool.query<Link>(
      `SELECT member_id AS "memberId", email, name, role, access_links.code_key AS "codeKey"
       FROM access_links JOIN members ON members.id = member_id
       WHERE token_hash = $1 AND expires_at > now()`,
      [hashOf(token)],
    );
    const link = rows[0];
    return link && { ...link, codeKey: this.sealed.open(link.codeKey, link.memberId) };
  }
}
