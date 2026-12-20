import { Injectable } from '@nestjs/common';
import { Cassandra } from '@orkult/service-kit';
import type { types } from 'cassandra-driver';
import { person } from '../ids.js';
import { MessageStore } from '../writing/message-store.js';

/** How many rows are read at a time from a box that may be very long. */
const BATCH = 500;

/** Someone left Orkult: their box goes, and so does every copy of what they sent. */
@Injectable()
export class ErasePerson {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly store: MessageStore,
  ) {}

  private get client() {
    return this.cassandra.client;
  }

  async erase(userId: string): Promise<void> {
    const user = person(userId);
    // First: from here on, nothing for or from this person is written again.
    await this.client.execute('INSERT INTO erased_users (user_id) VALUES (?)', [user]);

    await this.eachRow('SELECT * FROM by_sender WHERE sender_id = ?', [user], async (row) => {
      const messageId = row.get('message_id').toString();
      const recipientIds = ((row.get('recipient_ids') as types.Long[] | null) ?? []).map(String);
      await this.store.removeEverywhere({ messageId, senderId: userId, recipientIds });
    });
    await Promise.all([
      this.client.execute('DELETE FROM by_sender WHERE sender_id = ?', [user]),
      this.client.execute('DELETE FROM copies WHERE owner_id = ?', [user]),
      this.client.execute('DELETE FROM unread WHERE owner_id = ?', [user]),
      ...(['inbox', 'sent', 'trash'] as const).map((folder) =>
        this.client.execute('DELETE FROM by_folder WHERE owner_id = ? AND folder = ?', [
          user,
          folder,
        ]),
      ),
    ]);
  }

  private async eachRow(
    query: string,
    params: unknown[],
    handle: (row: types.Row) => Promise<void>,
  ): Promise<void> {
    let pageState: string | undefined;
    do {
      const result = await this.client.execute(query, params, { fetchSize: BATCH, pageState });
      for (const row of result.rows) await handle(row);
      pageState = result.pageState;
    } while (pageState);
  }
}
