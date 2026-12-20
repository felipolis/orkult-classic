import { Injectable } from '@nestjs/common';
import { MAX_STATUS_LENGTH } from '@orkult/contracts/people-rules';
import { SetStatusDenial, type Status } from '@orkult/contracts/profiles';
import { ProfileEvent } from '@orkult/contracts/profiles-events';
import { render } from '@orkult/formatting';
import { announce, inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';

/** The status line: up to 140 characters, with the styles and smileys of scraps, never HTML. */
@Injectable()
export class StatusService {
  constructor(private readonly pool: Pool) {}

  /**
   * Empty text takes the status away. The friends hear of it through the topic, only when it
   * changed: saving the same line again is no news.
   */
  async set(
    userId: string,
    typed: string,
  ): Promise<{ status: Status | undefined } | SetStatusDenial> {
    const text = typed.trim();
    if (text.length > MAX_STATUS_LENGTH) return SetStatusDenial.SET_STATUS_DENIAL_TOO_LONG;

    return inTransaction(this.pool, async (transaction) => {
      // Waits for an erasing at the same moment: a status never outlives its profile.
      await lockPeople(transaction, userId);
      const { rowCount } = await transaction.query('SELECT FROM general WHERE user_id = $1', [
        userId,
      ]);
      if (!rowCount) return SetStatusDenial.SET_STATUS_DENIAL_NO_PROFILE;
      const changed = await (text
        ? transaction.query(
            `INSERT INTO status (user_id, text) VALUES ($1, $2)
             ON CONFLICT (user_id) DO UPDATE SET text = excluded.text, set_at = now()
             WHERE status.text <> excluded.text`,
            [userId, text],
          )
        : transaction.query('DELETE FROM status WHERE user_id = $1', [userId]));
      if (!changed.rowCount) return { status: text ? statusOf(text) : undefined };
      await announce(transaction, {
        topic: 'profiles',
        key: userId,
        payload: ProfileEvent.encode({
          event: { $case: 'statusSet', value: { userId, text } },
        }).finish(),
      });
      return { status: text ? statusOf(text) : undefined };
    });
  }

  async read(userId: string): Promise<Status | undefined> {
    const { rows } = await this.pool.query<{ text: string }>(
      'SELECT text FROM status WHERE user_id = $1',
      [userId],
    );
    return rows[0] && statusOf(rows[0].text);
  }
}

function statusOf(text: string): Status {
  return { text, html: render(text, false) };
}
