import { Injectable } from '@nestjs/common';
import { MAX_EVENT_GUESTS } from '@orkult/contracts/event-rules';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { FriendsClient } from '../clients/friends.client.js';
import { announceEvent, summaryOf } from '../events/announce.js';
import { ANSWER_OF, type AnswerName, type EventRow, isOn } from '../events/event-row.js';
import { erasedAmong, lockEvent } from '../events/event-store.js';

/** Who comes: invited by the owner, or come in by themselves to an open event, and their answers. */
@Injectable()
export class GuestsService {
  constructor(
    private readonly pool: Pool,
    private readonly friends: FriendsClient,
  ) {}

  /**
   * Only the owner, while the event is on, and only friends of theirs whom neither ignores.
   * Someone invited before keeps their answer: a second invitation is no invitation.
   */
  async invite(
    ownerId: string,
    eventId: string,
    userIds: string[],
  ): Promise<{ invitedIds: string[]; refused: boolean; tooMany: boolean }> {
    const friends = await this.friends.closeFriends(
      ownerId,
      [...new Set(userIds)].filter((id) => id !== ownerId),
    );
    return inTransaction(this.pool, async (transaction) => {
      const event = await lockEvent(transaction, eventId, 'update');
      if (!event || event.ownerId !== ownerId || !isOn(event)) {
        return { invitedIds: [], refused: true, tooMany: false };
      }
      // An erasing of one of them waits for this, or this sees it.
      await lockPeople(transaction, ...friends);
      const erased = await erasedAmong(transaction, friends);
      const { rows } = await transaction.query<{ id: string }>(
        `SELECT user_id::text AS id FROM guests WHERE event_id = $1`,
        [eventId],
      );
      const already = new Set(rows.map(({ id }) => id));
      const newcomers = friends.filter((id) => !erased.has(id) && !already.has(id));
      if (newcomers.length === 0) return { invitedIds: [], refused: false, tooMany: false };
      // The owner counts as one.
      if (1 + already.size + newcomers.length > MAX_EVENT_GUESTS) {
        return { invitedIds: [], refused: false, tooMany: true };
      }
      await transaction.query(
        `INSERT INTO guests (event_id, user_id, answer, invited_by)
         SELECT $1, unnest($2::bigint[]), 'none', $3`,
        [eventId, newcomers, ownerId],
      );
      await announceEvent(transaction, eventId, {
        $case: 'invited',
        value: { event: summaryOf(event), guestIds: newcomers },
      });
      return { invitedIds: newcomers, refused: false, tooMany: false };
    });
  }

  /** "sim", "talvez" or "não", changed at will until the event is past or cancelled. */
  async answer(userId: string, eventId: string, answer: Exclude<AnswerName, 'none'>) {
    return inTransaction(this.pool, async (transaction) => {
      const event = await lockEvent(transaction, eventId, 'share');
      if (!event || !isOn(event)) return false;
      const { rows } = await transaction.query<{ answer: AnswerName }>(
        `SELECT answer FROM guests WHERE event_id = $1 AND user_id = $2 FOR UPDATE`,
        [eventId, userId],
      );
      const before = rows[0];
      if (!before) return false;
      // A second click changes nothing, and tells nobody.
      if (before.answer === answer) return true;
      await transaction.query(
        `UPDATE guests SET answer = $3, answered_at = now() WHERE event_id = $1 AND user_id = $2`,
        [eventId, userId, answer],
      );
      await this.announceAnswer(transaction, event, userId, answer);
      return true;
    });
  }

  /**
   * "participar": an open event takes whoever asks, while it is on, as going. Not someone its
   * owner ignores, and not someone invited already, who answers instead.
   */
  async join(userId: string, eventId: string): Promise<boolean> {
    const { rows } = await this.pool.query<{ ownerId: string }>(
      `SELECT owner_id::text AS "ownerId" FROM events WHERE id = $1`,
      [eventId],
    );
    const ownerId = rows[0]?.ownerId;
    if (!ownerId || ownerId === userId) return false;
    if (await this.friends.ownerIgnores(ownerId, userId)) return false;
    return inTransaction(this.pool, async (transaction) => {
      const event = await lockEvent(transaction, eventId, 'update');
      if (event?.privacy !== 'open' || !isOn(event)) return false;
      await lockPeople(transaction, userId);
      if ((await erasedAmong(transaction, [userId])).size > 0) return false;
      const { rows: counted } = await transaction.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM guests WHERE event_id = $1',
        [eventId],
      );
      if (1 + (counted[0]?.count ?? 0) >= MAX_EVENT_GUESTS) return false;
      const { rowCount } = await transaction.query(
        `INSERT INTO guests (event_id, user_id, answer, invited_by, answered_at)
         VALUES ($1, $2, 'yes', $2, now()) ON CONFLICT DO NOTHING`,
        [eventId, userId],
      );
      if (!rowCount) return false;
      await this.announceAnswer(transaction, event, userId, 'yes');
      return true;
    });
  }

  private async announceAnswer(
    transaction: PoolClient,
    event: EventRow,
    userId: string,
    answer: AnswerName,
  ) {
    await announceEvent(transaction, event.id, {
      $case: 'answered',
      value: { event: summaryOf(event), userId, answer: ANSWER_OF[answer] },
    });
  }
}
