import { Injectable } from '@nestjs/common';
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
    await this.pool.query(
      `INSERT INTO settings (user_id, choice) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET choice = EXCLUDED.choice`,
      [userId, choice],
    );
  }

  async saveAudience(userId: string, audience: AudienceName): Promise<void> {
    await this.pool.query(
      `INSERT INTO settings (user_id, audience) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET audience = EXCLUDED.audience`,
      [userId, audience],
    );
  }
}
