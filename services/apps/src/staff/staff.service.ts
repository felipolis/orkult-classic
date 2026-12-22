import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { PENDING_APPS_SHOWN } from '@orkult/contracts/app-rules';
import { type PendingApp, ReviewOutcome } from '@orkult/contracts/apps';
import { AppsAnnouncement } from '@orkult/contracts/apps-events';
import { announce, inTransaction, lockPeople, type Repetition, repeat } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { AppDataStore } from '../bridge/app-data.store.js';
import {
  APP_COLUMNS,
  type AppRow,
  CARD_COLUMNS,
  cardOf,
  cardValues,
  type ReadCard,
} from '../catalog/app-row.js';
import { announceListed, announceUnlisted } from '../catalog/listing.js';

const MINUTE_MS = 60 * 1000;
/** People cleared of a taken-down app in one go. */
const SWEEP_BATCH = 500;

/** A decision of the staff on the card they saw, sent at sentAt. */
export type Review = {
  appId: string;
  staffId: string;
  sentAt: number;
  approved: boolean;
  refusal: string;
};

/** What the staff decide about apps, through Moderação. */
@Injectable()
export class StaffService implements OnApplicationBootstrap, OnApplicationShutdown {
  private sweeping?: Repetition;

  constructor(
    private readonly pool: Pool,
    private readonly data: AppDataStore,
  ) {}

  onApplicationBootstrap(): void {
    this.sweeping = repeat(StaffService.name, MINUTE_MS, () => this.sweep());
  }

  /** New apps and changed cards, oldest first; a changed card shows as it would become. */
  async pending(): Promise<PendingApp[]> {
    const { rows } = await this.pool.query<AppRow>(
      `SELECT ${APP_COLUMNS} FROM apps a WHERE a.state = 'pending' OR a.draft IS NOT NULL
       ORDER BY a.sent_at, a.id LIMIT $1`,
      [PENDING_APPS_SHOWN],
    );
    return rows.map((row) => {
      const app = row.draft ? withCard(row, row.draft) : row;
      return {
        card: cardOf(app),
        cardUrl: app.card_url,
        canvasUrl: app.canvas_url,
        profileUrl: app.profile_url,
        sentAt: app.sent_at.getTime(),
      };
    });
  }

  /**
   * Decides on the card the staff saw: if the developer sent it again meanwhile, nothing is
   * decided, and the staff look again. The decision goes to Moderação's record with it.
   */
  async review(review: Review): Promise<ReviewOutcome> {
    const { appId, approved, refusal } = review;
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<AppRow>(
        `SELECT ${APP_COLUMNS} FROM apps a WHERE a.id = $1 FOR UPDATE`,
        [appId],
      );
      const app = rows[0];
      if (!app || (app.state !== 'pending' && !app.draft)) {
        return ReviewOutcome.REVIEW_OUTCOME_ALREADY_DECIDED;
      }
      if (app.developer_id === review.staffId) return ReviewOutcome.REVIEW_OUTCOME_OWN_APP;
      if (app.sent_at.getTime() !== review.sentAt) return ReviewOutcome.REVIEW_OUTCOME_CHANGED;
      const seen = app.draft ?? undefined;
      await announceReviewed(transaction, review, seen?.title ?? app.title);
      if (!approved) {
        // A changed card refused leaves the approved one as it was.
        await transaction.query(
          `UPDATE apps SET draft = NULL, refusal = $2,
             state = CASE WHEN state = 'pending' THEN 'refused' ELSE state END
           WHERE id = $1`,
          [appId, refusal],
        );
        return ReviewOutcome.REVIEW_OUTCOME_REVIEWED;
      }
      const card = seen;
      const { rows: done } = await transaction.query<AppRow>(
        `UPDATE apps a SET state = 'approved', draft = NULL, refusal = '',
           approved_at = coalesce(approved_at, now())
           ${card ? `, (${CARD_COLUMNS}) = ($2, $3, $4, $5, $6, $7, $8)` : ''}
         WHERE a.id = $1 RETURNING ${APP_COLUMNS}`,
        card ? [appId, ...cardValues(card)] : [appId],
      );
      const listed = done[0];
      if (listed) await announceListed(transaction, listed);
      return ReviewOutcome.REVIEW_OUTCOME_REVIEWED;
    });
  }

  /** Off the air for everyone at once; its people's data goes right after, a few at a time. */
  async takeDown(appId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        `UPDATE apps SET state = 'taken_down', draft = NULL WHERE id = $1 AND state <> 'taken_down'`,
        [appId],
      );
      if (rowCount) await announceUnlisted(transaction, appId);
    });
    await this.sweep();
  }

  /**
   * Clears the people of apps taken down: their data, then their addition. Each person is held
   * meanwhile, as when they remove an app: a write of the app at that moment waits, then finds
   * the app gone.
   */
  async sweep(): Promise<void> {
    for (;;) {
      const { rows } = await this.pool.query<{ app_id: string; user_id: string }>(
        `SELECT d.app_id, d.user_id FROM additions d JOIN apps a ON a.id = d.app_id
         WHERE a.state = 'taken_down' LIMIT $1`,
        [SWEEP_BATCH],
      );
      if (rows.length === 0) break;
      for (const { app_id: appId, user_id: userId } of rows) {
        await inTransaction(this.pool, async (transaction) => {
          await lockPeople(transaction, userId);
          await this.data.forget(appId, userId);
          await transaction.query('DELETE FROM additions WHERE app_id = $1 AND user_id = $2', [
            appId,
            userId,
          ]);
        });
      }
    }
    await this.pool.query(
      `DELETE FROM reviews r USING apps a WHERE a.id = r.app_id AND a.state = 'taken_down'`,
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.sweeping?.stop();
  }
}

/** Tells Moderação what the staff decided, so its record has it. */
async function announceReviewed(
  transaction: PoolClient,
  { appId, staffId, approved, refusal }: Review,
  title: string,
): Promise<void> {
  await announce(transaction, {
    topic: 'apps',
    key: appId,
    payload: AppsAnnouncement.encode({
      announcement: {
        $case: 'reviewed',
        value: { appId, staffId, approved, title, refusal: approved ? '' : refusal },
      },
    }).finish(),
  });
}

function withCard(app: AppRow, card: ReadCard): AppRow {
  return {
    ...app,
    title: card.title,
    author: card.author,
    description: card.description,
    thumbnail_url: card.thumbnailUrl,
    screenshot_url: card.screenshotUrl,
    canvas_url: card.canvasUrl,
    profile_url: card.profileUrl,
  };
}
