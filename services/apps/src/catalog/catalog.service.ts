import { Injectable } from '@nestjs/common';
import { DIRECTORY_PAGE, FROM_FRIENDS, NEWEST } from '@orkult/contracts/app-rules';
import type {
  AppCard,
  DirectoryResponse,
  GetAppResponse,
  GetCardsResponse,
  ListApprovedAppsResponse,
  Review,
} from '@orkult/contracts/apps';
import { Pool, type PoolClient } from 'pg';
import { People } from '../people/people.clients.js';
import { APP_COLUMNS, type AppRow, cardOf, visibleTo } from './app-row.js';
import { listedOf } from './listing.js';

/** The latest comments on an app's page. Inferred. */
const COMMENTS_SHOWN = 10;
/** Approved apps a page, for Busca. */
const LISTING_PAGE = 200;

type ReviewRow = { user_id: string; stars: number; comment: string; rated_at: Date };

/** The directory and each app's page. */
@Injectable()
export class CatalogService {
  constructor(
    private readonly pool: Pool,
    private readonly people: People,
  ) {}

  async find(appId: string, client: Pool | PoolClient = this.pool): Promise<AppRow | undefined> {
    const { rows } = await client.query<AppRow>(
      `SELECT ${APP_COLUMNS} FROM apps a WHERE a.id = $1`,
      [appId],
    );
    return rows[0];
  }

  /**
   * The app, held until the transaction ends: a take-down waits for what is done with it, and
   * what comes after finds it taken down.
   */
  async held(appId: string, transaction: PoolClient): Promise<AppRow | undefined> {
    const { rows } = await transaction.query<AppRow>(
      `SELECT ${APP_COLUMNS} FROM apps a WHERE a.id = $1 FOR SHARE`,
      [appId],
    );
    return rows[0];
  }

  async directory(viewerId: string, page: number): Promise<DirectoryResponse> {
    const [popular, newest, fromFriends] = await Promise.all([
      this.pool.query<AppRow>(
        `SELECT ${APP_COLUMNS} FROM apps a WHERE a.state = 'approved'
         ORDER BY a.users DESC, a.id LIMIT $1 OFFSET $2`,
        [DIRECTORY_PAGE + 1, page * DIRECTORY_PAGE],
      ),
      this.pool.query<AppRow>(
        `SELECT ${APP_COLUMNS} FROM apps a WHERE a.state = 'approved'
         ORDER BY a.approved_at DESC, a.id LIMIT $1`,
        [NEWEST],
      ),
      this.fromFriends(viewerId),
    ]);
    return {
      popular: popular.rows.slice(0, DIRECTORY_PAGE).map(cardOf),
      hasNext: popular.rows.length > DIRECTORY_PAGE,
      newest: newest.rows.map(cardOf),
      fromFriends,
    };
  }

  /** The apps most of the viewer's friends added, which the viewer has not. */
  private async fromFriends(viewerId: string): Promise<AppCard[]> {
    const friends = await this.people.friendsOf(viewerId);
    if (friends.length === 0) return [];
    const { rows } = await this.pool.query<AppRow>(
      `SELECT ${APP_COLUMNS} FROM apps a
       JOIN (SELECT app_id, count(*) AS friends FROM additions
             WHERE user_id = ANY($1::bigint[]) GROUP BY app_id) f ON f.app_id = a.id
       WHERE a.state = 'approved'
         AND NOT EXISTS (SELECT 1 FROM additions mine WHERE mine.user_id = $2 AND mine.app_id = a.id)
       ORDER BY f.friends DESC, a.users DESC, a.id LIMIT $3`,
      [friends, viewerId, FROM_FRIENDS],
    );
    return rows.map(cardOf);
  }

  async page(viewerId: string, appId: string): Promise<GetAppResponse> {
    const app = await this.find(appId);
    if (!app || !visibleTo(app, viewerId)) return { reviews: [], refusal: '' };
    const [addition, reviews, own] = await Promise.all([
      this.pool.query<{ on_profile: boolean; posts_updates: boolean; position: number }>(
        'SELECT on_profile, posts_updates, position FROM additions WHERE user_id = $1 AND app_id = $2',
        [viewerId, appId],
      ),
      this.pool.query<ReviewRow>(
        `SELECT user_id, stars, comment, rated_at FROM reviews
         WHERE app_id = $1 AND comment <> '' ORDER BY rated_at DESC LIMIT $2`,
        [appId, COMMENTS_SHOWN],
      ),
      this.pool.query<ReviewRow>(
        'SELECT user_id, stars, comment, rated_at FROM reviews WHERE app_id = $1 AND user_id = $2',
        [appId, viewerId],
      ),
    ]);
    const added = addition.rows[0];
    const ownReview = own.rows[0];
    return {
      card: cardOf(app),
      ...(added
        ? {
            addition: {
              onProfile: added.on_profile,
              postsUpdates: added.posts_updates,
              position: added.position,
            },
          }
        : {}),
      reviews: reviews.rows.map(reviewOf),
      ...(ownReview ? { ownReview: reviewOf(ownReview) } : {}),
      refusal: app.developer_id === viewerId ? app.refusal : '',
    };
  }

  /** Every app in the directory, a page at a time, as Busca keeps them. */
  async approved(after: string): Promise<ListApprovedAppsResponse> {
    const { rows } = await this.pool.query<AppRow & { version: string }>(
      `SELECT ${APP_COLUMNS}, a.search_version::text AS version FROM apps a WHERE a.state = 'approved' AND ($1 = '' OR a.id > $1::uuid)
       ORDER BY a.id LIMIT $2`,
      [after, LISTING_PAGE],
    );
    const last = rows.at(-1);
    return {
      apps: rows.map((row) => listedOf(row, Number(row.version))),
      next: rows.length === LISTING_PAGE && last ? last.id : '',
    };
  }

  /** The cards of the apps the search found, in its order; only those in the directory. */
  async cards(appIds: string[]): Promise<GetCardsResponse> {
    const { rows } = await this.pool.query<AppRow>(
      `SELECT ${APP_COLUMNS} FROM apps a WHERE a.id = ANY($1::uuid[]) AND a.state = 'approved'`,
      [appIds],
    );
    const byId = new Map(rows.map((row) => [row.id, row]));
    return {
      cards: appIds.flatMap((appId) => {
        const row = byId.get(appId);
        return row ? [cardOf(row)] : [];
      }),
    };
  }
}

function reviewOf(row: ReviewRow): Review {
  return {
    userId: row.user_id,
    stars: row.stars,
    comment: row.comment,
    ratedAt: row.rated_at.getTime(),
  };
}
