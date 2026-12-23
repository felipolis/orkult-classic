import { Injectable } from '@nestjs/common';
import type { NoticeKind } from '@orkult/contracts/notice-kinds';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';
import { choiceOf } from '../settings/email-choices.js';
import { updateIdOf } from '../updates/update.js';
import { NoticeEvents } from './notice-events.js';

/** Something that happened to someone, because of someone else. */
export type Happened = {
  /** The same cause always has the same id, and is told once. */
  id: string;
  /** Told once for good, even when it happens again months later. */
  onceForGood?: boolean;
  at: Date;
  userId: string;
  senderId: string;
  /** The words it carries, such as a teaser. */
  detail?: string | undefined;
  /** The id of what it opens, such as a photo. */
  target?: string | undefined;
};

/** The notices that go as a message on Orkult, to whoever chose so. */
@Injectable()
export class NoticesService {
  constructor(
    private readonly pool: Pool,
    private readonly events: NoticeEvents,
  ) {}

  async add(
    kind: NoticeKind,
    { id, at, userId, senderId, detail = '', target = '' }: Happened,
  ): Promise<void> {
    if (!(await this.wanted(userId, kind))) return;
    // The first message of a cause is the only one, even when the cause comes again later.
    const { rows } = await this.pool.query<{ messageId: string; sent: boolean }>(
      `INSERT INTO notices (cause_id, message_id) VALUES ($1, $2)
       ON CONFLICT (cause_id) DO UPDATE SET message_id = notices.message_id
       RETURNING message_id AS "messageId", sent`,
      [id, updateIdOf(at, 'notice', id)],
    );
    const [notice] = rows;
    if (!notice || notice.sent) return;
    const { messageId } = notice;
    await this.events.send({ messageId, senderId, recipientId: userId, kind, detail, target });
    await this.pool.query('UPDATE notices SET sent = true WHERE cause_id = $1', [id]);
  }

  /** Whether this was told once for good before. */
  async toldForGood(id: string): Promise<boolean> {
    const { rowCount } = await this.pool.query('SELECT FROM told_once WHERE cause_id = $1', [id]);
    return rowCount === 1;
  }

  /** Nothing is written about someone who has just left. */
  async tellNoMore({ id, userId, senderId }: Happened): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId, senderId);
      await transaction.query(
        `INSERT INTO told_once (cause_id, user_id, sender_id)
         SELECT $1, $2, $3
         WHERE NOT EXISTS (SELECT FROM erased_users WHERE user_id IN ($2::bigint, $3::bigint))
         ON CONFLICT DO NOTHING`,
        [id, userId, senderId],
      );
    });
  }

  private async wanted(userId: string, kind: NoticeKind): Promise<boolean> {
    const choice = choiceOf(kind);
    if (!choice) return false;
    const { rows } = await this.pool.query<{ byMessage: boolean | null }>(
      'SELECT by_message AS "byMessage" FROM email_choices WHERE user_id = $1 AND kind = $2',
      [userId, choice.kind],
    );
    return rows[0]?.byMessage ?? choice.byMessage;
  }
}
