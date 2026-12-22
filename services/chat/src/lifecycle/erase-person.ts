import { Injectable } from '@nestjs/common';
import { Cassandra } from '@orkult/service-kit';
import { Pool } from 'pg';
import { person } from '../ids.js';
import { LineStore } from '../lines/line-store.js';
import { ChatSettings } from '../list/chat-settings.js';
import { PresenceStore } from '../presence/presence-store.js';

/** Someone left Orkult: their conversations go, with both sides, and so do their lists. */
@Injectable()
export class ErasePerson {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly pool: Pool,
    private readonly lines: LineStore,
    private readonly presence: PresenceStore,
    private readonly settings: ChatSettings,
  ) {}

  async erase(userId: string): Promise<void> {
    const user = person(userId);
    const client = this.cassandra.client;
    // First: from here on, nothing for or from this person is written again.
    await Promise.all([
      client.execute('INSERT INTO erased_users (user_id) VALUES (?)', [user]),
      this.pool.query('INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [
        userId,
      ]),
    ]);
    await this.presence.forget(userId);

    for (const otherId of await this.lines.talksOf(userId)) await this.lines.erase(userId, otherId);

    await Promise.all([
      this.settings.erase(userId),
      this.pool.query('DELETE FROM lists WHERE owner_id = $1 OR friend_id = $1', [userId]),
      this.pool.query('DELETE FROM list_choices WHERE owner_id = $1 OR friend_id = $1', [userId]),
      this.pool.query('DELETE FROM lists_ranked WHERE owner_id = $1', [userId]),
      this.pool.query('DELETE FROM recent_scraps WHERE author_id = $1 OR owner_id = $1', [userId]),
    ]);
  }
}
