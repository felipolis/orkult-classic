import { Injectable } from '@nestjs/common';
import { MAX_APPS } from '@orkult/contracts/app-rules';
import { AddDenial, type AddedApp, RateDenial } from '@orkult/contracts/apps';
import { AppsAnnouncement } from '@orkult/contracts/apps-events';
import { announce, inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { AppDataStore } from '../bridge/app-data.store.js';
import { APP_COLUMNS, type AppRow, cardOf, visibleTo } from '../catalog/app-row.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { People } from '../people/people.clients.js';

export type Choices = { onProfile: boolean; postsUpdates: boolean };

type AddedRow = AppRow & { on_profile: boolean; posts_updates: boolean; position: number };

/** Who added which app, in what order, and how. */
@Injectable()
export class AdditionsService {
  constructor(
    private readonly pool: Pool,
    private readonly catalog: CatalogService,
    private readonly people: People,
    private readonly data: AppDataStore,
  ) {}

  async add(userId: string, appId: string, choices: Choices): Promise<AddDenial | undefined> {
    return inTransaction(this.pool, async (transaction) => {
      // Two additions at once take turns, so no one passes 25.
      await lockPeople(transaction, userId);
      if (await this.erased(transaction, userId)) return undefined;
      const app = await this.catalog.held(appId, transaction);
      if (!app || !visibleTo(app, userId)) return AddDenial.ADD_DENIAL_NO_SUCH_APP;
      const { rows } = await transaction.query<{ count: number; has: boolean; last: number }>(
        `SELECT count(*)::int AS count, bool_or(app_id = $2) AS has,
           coalesce(max(position), 0) AS last
         FROM additions WHERE user_id = $1`,
        [userId, appId],
      );
      const mine = rows[0] ?? { count: 0, has: false, last: 0 };
      if (mine.has) return undefined;
      if (mine.count >= MAX_APPS) return AddDenial.ADD_DENIAL_TOO_MANY;
      await transaction.query(
        `INSERT INTO additions (user_id, app_id, position, on_profile, posts_updates)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, appId, mine.last + 1, choices.onProfile, choices.postsUpdates],
      );
      return undefined;
    });
  }

  /**
   * The app goes, with all the person keeps in it, their rating and the updates it posted for
   * them. The data goes first, while the person is held: an app writing at that moment waits,
   * then finds the app gone.
   */
  async remove(userId: string, appId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await this.data.forget(appId, userId);
      const { rowCount } = await transaction.query(
        'DELETE FROM additions WHERE user_id = $1 AND app_id = $2',
        [userId, appId],
      );
      await transaction.query('DELETE FROM reviews WHERE user_id = $1 AND app_id = $2', [
        userId,
        appId,
      ]);
      // Keyed by the app, as its activities: it comes after every update the app posted.
      if (rowCount) {
        await announce(transaction, {
          topic: 'apps',
          key: appId,
          payload: AppsAnnouncement.encode({
            announcement: { $case: 'removed', value: { userId, appId } },
          }).finish(),
        });
      }
    });
  }

  async choose(userId: string, appId: string, choices: Choices): Promise<void> {
    await this.pool.query(
      `UPDATE additions SET on_profile = $3, posts_updates = $4
       WHERE user_id = $1 AND app_id = $2`,
      [userId, appId, choices.onProfile, choices.postsUpdates],
    );
  }

  /** Only a list of every one of the person's apps, each once, changes the order. */
  async arrange(userId: string, appIds: string[]): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      const { rows } = await transaction.query<{ app_id: string }>(
        'SELECT app_id FROM additions WHERE user_id = $1',
        [userId],
      );
      const mine = new Set(rows.map((row) => row.app_id));
      if (appIds.length !== mine.size || !appIds.every((appId) => mine.has(appId))) return;
      if (new Set(appIds).size !== appIds.length) return;
      await transaction.query(
        `UPDATE additions d SET position = o.position
         FROM unnest($2::uuid[]) WITH ORDINALITY AS o(app_id, position)
         WHERE d.user_id = $1 AND d.app_id = o.app_id`,
        [userId, appIds],
      );
    });
  }

  /**
   * The person's own apps, all of them; someone else's, only those on their profile, and none
   * for whom they ignore or keep out of the whole profile.
   */
  async list(ownerId: string, viewerId: string): Promise<AddedApp[]> {
    const own = ownerId === viewerId;
    if (!own && !(await this.people.showsProfile(ownerId, viewerId))) return [];
    const { rows } = await this.pool.query<AddedRow>(
      `SELECT ${APP_COLUMNS}, d.on_profile, d.posts_updates, d.position
       FROM additions d JOIN apps a ON a.id = d.app_id
       WHERE d.user_id = $1 AND ($2 OR d.on_profile)
       ORDER BY d.position, a.id`,
      [ownerId, own],
    );
    return rows
      .filter((row) => visibleTo(row, ownerId))
      .map((row) => ({
        card: cardOf(row),
        addition: {
          onProfile: row.on_profile,
          postsUpdates: row.posts_updates,
          position: row.position,
        },
      }));
  }

  /** Whether the person has the app, and how. */
  async addition(
    userId: string,
    appId: string,
    client: Pool | PoolClient = this.pool,
  ): Promise<Choices | undefined> {
    const { rows } = await client.query<{ on_profile: boolean; posts_updates: boolean }>(
      'SELECT on_profile, posts_updates FROM additions WHERE user_id = $1 AND app_id = $2',
      [userId, appId],
    );
    const row = rows[0];
    return row && { onProfile: row.on_profile, postsUpdates: row.posts_updates };
  }

  /** Who among these people has the app. */
  async havingIt(appId: string, userIds: string[]): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const { rows } = await this.pool.query<{ user_id: string }>(
      'SELECT user_id FROM additions WHERE app_id = $1 AND user_id = ANY($2::bigint[])',
      [appId, userIds],
    );
    return new Set(rows.map((row) => row.user_id));
  }

  async rate(
    userId: string,
    appId: string,
    stars: number,
    comment: string,
  ): Promise<RateDenial | undefined> {
    const app = await this.catalog.find(appId);
    if (!app || !visibleTo(app, userId)) return RateDenial.RATE_DENIAL_NO_SUCH_APP;
    if (app.developer_id === userId) return RateDenial.RATE_DENIAL_OWN_APP;
    // Only while the person has the app: removing it at the same time leaves no rating behind.
    const { rowCount } = await this.pool.query(
      `INSERT INTO reviews (app_id, user_id, stars, comment)
       SELECT $1, $2, $3, $4 WHERE EXISTS
         (SELECT 1 FROM additions WHERE user_id = $2 AND app_id = $1 FOR KEY SHARE)
       ON CONFLICT (app_id, user_id)
       DO UPDATE SET stars = excluded.stars, comment = excluded.comment, rated_at = now()`,
      [appId, userId, stars, comment],
    );
    return rowCount ? undefined : RateDenial.RATE_DENIAL_NOT_ADDED;
  }

  private async erased(transaction: PoolClient, userId: string): Promise<boolean> {
    const { rowCount } = await transaction.query('SELECT 1 FROM erased_users WHERE user_id = $1', [
      userId,
    ]);
    return Boolean(rowCount);
  }
}
