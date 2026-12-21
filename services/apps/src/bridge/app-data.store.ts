import { Injectable } from '@nestjs/common';
import { Cassandra } from '@orkult/service-kit';

/** Partitions read at once, so a thousand friends never open a thousand reads together. */
const AT_ONCE = 50;

/** What each app keeps of each person, in Cassandra. */
@Injectable()
export class AppDataStore {
  constructor(private readonly cassandra: Cassandra) {}

  async read(appId: string, userId: string): Promise<Map<string, string>> {
    const result = await this.cassandra.client.execute(
      'SELECT key, value FROM app_data WHERE app_id = ? AND user_id = ?',
      [appId, userId],
      { prepare: true },
    );
    return new Map(
      result.rows.map((row) => [row.get('key') as string, row.get('value') as string]),
    );
  }

  /** Each person's data, in the order asked. */
  async readMany(appId: string, userIds: string[]): Promise<Map<string, string>[]> {
    const found: Map<string, string>[] = [];
    for (let start = 0; start < userIds.length; start += AT_ONCE) {
      const slice = userIds.slice(start, start + AT_ONCE);
      found.push(...(await Promise.all(slice.map((userId) => this.read(appId, userId)))));
    }
    return found;
  }

  async write(appId: string, userId: string, key: string, value: string): Promise<void> {
    await this.cassandra.client.batch(
      [
        {
          query: 'INSERT INTO app_data (app_id, user_id, key, value) VALUES (?, ?, ?, ?)',
          params: [appId, userId, key, value],
        },
        { query: 'INSERT INTO by_user (user_id, app_id) VALUES (?, ?)', params: [userId, appId] },
      ],
      { prepare: true, logged: true },
    );
  }

  async remove(appId: string, userId: string, key: string): Promise<void> {
    await this.cassandra.client.execute(
      'DELETE FROM app_data WHERE app_id = ? AND user_id = ? AND key = ?',
      [appId, userId, key],
      { prepare: true },
    );
  }

  /** All the person's data in the app: when they remove it, or it is taken down. */
  async forget(appId: string, userId: string): Promise<void> {
    await this.cassandra.client.batch(
      [
        { query: 'DELETE FROM app_data WHERE app_id = ? AND user_id = ?', params: [appId, userId] },
        { query: 'DELETE FROM by_user WHERE user_id = ? AND app_id = ?', params: [userId, appId] },
      ],
      { prepare: true, logged: true },
    );
  }

  /** All the person's data in every app: when they leave Orkult. */
  async forgetPerson(userId: string): Promise<void> {
    const result = await this.cassandra.client.execute(
      'SELECT app_id FROM by_user WHERE user_id = ?',
      [userId],
      { prepare: true },
    );
    for (const row of result.rows) await this.forget(String(row.get('app_id')), userId);
  }
}
