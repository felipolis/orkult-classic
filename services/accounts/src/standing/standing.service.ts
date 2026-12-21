import { Injectable } from '@nestjs/common';
import type { GetStandingResponse } from '@orkult/contracts/accounts';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { Departures } from '../lifecycle/departures.js';

/** What the staff decide about an account, through Moderação. */
@Injectable()
export class StandingService {
  constructor(
    private readonly pool: Pool,
    private readonly departures: Departures,
  ) {}

  /**
   * Until a time. A shorter one never cuts a longer one short: two cases about the same person
   * end at the later time. The sessions end at once.
   */
  async suspend(userId: string, until: Date): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        `UPDATE users SET suspended_until = greatest(suspended_until, $2)
         WHERE id = $1 AND removed_at IS NULL`,
        [userId, until],
      );
      if (!rowCount) return false;
      await transaction.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      return true;
    });
  }

  /**
   * The person no longer shows to anyone. The account is kept, so the address cannot sign up
   * again at once, and is erased with everything else six months on. Asked twice, done once.
   */
  async remove(userId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      // Locked first: a second request waits here, then finds it already removed.
      const { rows } = await transaction.query<{ removed: boolean }>(
        'SELECT removed_at IS NOT NULL AS removed FROM users WHERE id = $1 FOR UPDATE',
        [userId],
      );
      const account = rows[0];
      if (!account) return false;
      if (account.removed) return true;
      await transaction.query(
        'UPDATE users SET removed_at = now(), suspended_until = NULL WHERE id = $1',
        [userId],
      );
      await transaction.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM password_resets WHERE user_id = $1', [userId]);
      await this.departures.remove(transaction, userId);
      await announce(transaction, {
        topic: 'accounts',
        key: userId,
        payload: AccountEvent.encode({ event: { $case: 'removed', value: { userId } } }).finish(),
      });
      return true;
    });
  }

  async get(userId: string): Promise<GetStandingResponse> {
    const { rows } = await this.pool.query<{ suspendedUntil: Date | null; removed: boolean }>(
      `SELECT CASE WHEN suspended_until > now() THEN suspended_until END AS "suspendedUntil",
              removed_at IS NOT NULL AS removed
       FROM users WHERE id = $1`,
      [userId],
    );
    const account = rows[0];
    return account
      ? {
          exists: true,
          suspendedUntil: account.suspendedUntil ?? undefined,
          removed: account.removed,
        }
      : { exists: false, removed: false };
  }
}
