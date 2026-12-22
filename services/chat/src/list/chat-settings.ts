import { Injectable } from '@nestjs/common';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';

/** What the person chose under their name. */
export type ChoiceName = 'available' | 'busy' | 'offline';
/** Who sees whether they are on line. */
export type AudienceName = 'chat_list' | 'all_friends';

export type Settings = { choice: ChoiceName; audience: AudienceName };

/** What every account starts with. */
export const STARTING_SETTINGS: Settings = { choice: 'available', audience: 'chat_list' };

/** The choices of each person about the chat, kept until they change them. */
@Injectable()
export class ChatSettings {
  constructor(private readonly pool: Pool) {}

  async of(userId: string): Promise<Settings> {
    return (await this.ofMany([userId])).get(userId) ?? STARTING_SETTINGS;
  }

  /** Only of those who changed something; the others have the starting settings. */
  async ofMany(userIds: string[]): Promise<Map<string, Settings>> {
    const { rows } = await this.pool.query<{ id: string } & Settings>(
      'SELECT user_id::text AS id, choice, audience FROM settings WHERE user_id = ANY($1::bigint[])',
      [userIds],
    );
    return new Map(rows.map(({ id, choice, audience }) => [id, { choice, audience }]));
  }

  async choose(userId: string, choice: ChoiceName): Promise<void> {
    await this.save(
      userId,
      `INSERT INTO settings (user_id, choice) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET choice = EXCLUDED.choice`,
      choice,
    );
  }

  async saveAudience(userId: string, audience: AudienceName): Promise<void> {
    await this.save(
      userId,
      `INSERT INTO settings (user_id, audience) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET audience = EXCLUDED.audience`,
      audience,
    );
  }

  /** In the erasing of the person, once they are among the erased. */
  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await transaction.query('DELETE FROM settings WHERE user_id = $1', [userId]);
    });
  }

  /** Nothing for someone who left: an erasing waits for this, or this finds it done. */
  private async save(userId: string, query: string, chosen: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      const { rowCount } = await transaction.query('SELECT FROM erased_users WHERE user_id = $1', [
        userId,
      ]);
      if (!rowCount) await transaction.query(query, [userId, chosen]);
    });
  }
}
