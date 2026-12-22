import { Injectable } from '@nestjs/common';
import { type Member, type OpenedSession, RecordStep } from '@orkult/contracts/staff';
import { createToken, hashOf, inFuture, inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { IDLE_MINUTES, SESSION_MS } from '../lifecycle/lifetimes.js';
import { HAS_ACCESS, MEMBER } from '../members/member-row.js';
import { record } from '../record/record.service.js';

/** In a query on `sessions`: neither past its end nor left alone too long. */
export const ACTIVE_SESSION = `expires_at > now()
  AND last_seen_at > now() - interval '${IDLE_MINUTES} minutes'`;

/** For whoever just proved who they are, in the same transaction that saw it. */
export async function openSession(
  transaction: PoolClient,
  memberId: string,
): Promise<OpenedSession> {
  const { token, hash } = createToken();
  const expiresAt = inFuture(SESSION_MS);
  await transaction.query(
    'INSERT INTO sessions (token_hash, member_id, expires_at) VALUES ($1, $2, $3)',
    [hash, memberId, expiresAt],
  );
  await transaction.query('UPDATE members SET last_log_in_at = now() WHERE id = $1', [memberId]);
  return { token, expiresAt };
}

@Injectable()
export class SessionsService {
  constructor(private readonly pool: Pool) {}

  /** Each look keeps the session awake, written down once a minute at most. */
  async whose(token: string): Promise<Member | undefined> {
    const { rows } = await this.pool.query<Member>(
      `WITH seen AS (
         UPDATE sessions SET last_seen_at = now()
         WHERE token_hash = $1 AND ${ACTIVE_SESSION} AND last_seen_at < now() - interval '1 minute'
       )
       SELECT ${MEMBER} FROM sessions JOIN members ON members.id = member_id
       WHERE token_hash = $1 AND ${ACTIVE_SESSION} AND ${HAS_ACCESS}`,
      [hashOf(token)],
    );
    return rows[0];
  }

  async close(token: string, clientAddress: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ staffId: string }>(
        'DELETE FROM sessions WHERE token_hash = $1 RETURNING member_id AS "staffId"',
        [hashOf(token)],
      );
      const staffId = rows[0]?.staffId;
      if (staffId) {
        await record(transaction, {
          step: RecordStep.RECORD_STEP_LOGGED_OUT,
          staffId,
          clientAddress,
        });
      }
    });
  }
}
