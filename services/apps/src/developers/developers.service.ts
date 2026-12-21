import { Injectable } from '@nestjs/common';
import { APPS_PER_DEVELOPER } from '@orkult/contracts/app-rules';
import { CardDenial, type DeveloperApp } from '@orkult/contracts/apps';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import {
  APP_COLUMNS,
  type AppRow,
  CARD_COLUMNS,
  cardOf,
  cardValues,
  type ReadCard,
} from '../catalog/app-row.js';
import { CardReader } from '../catalog/card-reader.js';

/** "Desenvolvedores": who sends an app, and the card read again when it changes. */
@Injectable()
export class DevelopersService {
  constructor(
    private readonly pool: Pool,
    private readonly reader: CardReader,
  ) {}

  async register(developerId: string, typed: string): Promise<string | CardDenial> {
    const url = this.reader.address(typed);
    if (!url) return CardDenial.CARD_DENIAL_UNREACHABLE;
    const sent = await this.reader.read(url);
    if (sent === 'unreachable') return CardDenial.CARD_DENIAL_UNREACHABLE;
    if (sent === 'invalid') return CardDenial.CARD_DENIAL_INVALID;
    if (sent.developerId !== developerId) return CardDenial.CARD_DENIAL_NOT_OWNER;
    const { card } = sent;
    return inTransaction(this.pool, async (transaction) => {
      // Two apps sent at once take turns, so no one passes the limit.
      await lockPeople(transaction, developerId);
      const { rows } = await transaction.query<{ count: number; erased: boolean }>(
        `SELECT (SELECT count(*)::int FROM apps WHERE developer_id = $1) AS count,
           EXISTS (SELECT 1 FROM erased_users WHERE user_id = $1) AS erased`,
        [developerId],
      );
      const mine = rows[0] ?? { count: 0, erased: false };
      if (mine.erased || mine.count >= APPS_PER_DEVELOPER) return CardDenial.CARD_DENIAL_TOO_MANY;
      const made = await transaction.query<{ id: string }>(
        `INSERT INTO apps (developer_id, card_url, ${CARD_COLUMNS})
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (card_url) DO NOTHING RETURNING id`,
        [developerId, url.href, ...cardValues(card)],
      );
      return made.rows[0]?.id ?? CardDenial.CARD_DENIAL_ALREADY_REGISTERED;
    });
  }

  async own(developerId: string): Promise<DeveloperApp[]> {
    const { rows } = await this.pool.query<AppRow>(
      `SELECT ${APP_COLUMNS} FROM apps a WHERE a.developer_id = $1 ORDER BY a.sent_at, a.id`,
      [developerId],
    );
    return rows.map((app) => ({ card: cardOf(app), cardUrl: app.card_url, refusal: app.refusal }));
  }

  /**
   * The card read again. One not yet approved changes at once and waits for the staff again; an
   * approved one keeps its card in the directory until the staff look at the new one.
   */
  async refresh(developerId: string, appId: string): Promise<CardDenial | undefined> {
    const before = await this.mine(this.pool, developerId, appId);
    if (!before) return CardDenial.CARD_DENIAL_UNREACHABLE;
    if (before.state === 'taken_down') return CardDenial.CARD_DENIAL_TAKEN_DOWN;
    const url = this.reader.address(before.card_url);
    const sent = url ? await this.reader.read(url) : 'unreachable';
    if (sent === 'unreachable') return CardDenial.CARD_DENIAL_UNREACHABLE;
    if (sent === 'invalid') return CardDenial.CARD_DENIAL_INVALID;
    // Read again, the card must still be theirs.
    if (sent.developerId !== developerId) return CardDenial.CARD_DENIAL_NOT_OWNER;
    const { card } = sent;
    return inTransaction(this.pool, async (transaction) => {
      // The staff may be deciding right now: whichever comes second sees the other.
      const app = await this.mine(transaction, developerId, appId, 'FOR UPDATE');
      if (!app || app.state === 'taken_down') return CardDenial.CARD_DENIAL_TAKEN_DOWN;
      if (app.state === 'approved') {
        await transaction.query(
          `UPDATE apps SET draft = $2::jsonb, refusal = '', sent_at = now() WHERE id = $1`,
          [appId, sameCard(app, card) ? null : JSON.stringify(card)],
        );
      } else {
        await transaction.query(
          `UPDATE apps SET (${CARD_COLUMNS}) = ($2, $3, $4, $5, $6, $7, $8),
             state = 'pending', refusal = '', sent_at = now()
           WHERE id = $1`,
          [appId, ...cardValues(card)],
        );
      }
      return undefined;
    });
  }

  private async mine(
    client: Pool | PoolClient,
    developerId: string,
    appId: string,
    lock = '',
  ): Promise<AppRow | undefined> {
    const { rows } = await client.query<AppRow>(
      `SELECT ${APP_COLUMNS} FROM apps a WHERE a.id = $1 AND a.developer_id = $2 ${lock}`,
      [appId, developerId],
    );
    return rows[0];
  }
}

function sameCard(app: AppRow, card: ReadCard): boolean {
  return (
    app.title === card.title &&
    app.author === card.author &&
    app.description === card.description &&
    app.thumbnail_url === card.thumbnailUrl &&
    app.screenshot_url === card.screenshotUrl &&
    app.canvas_url === card.canvasUrl &&
    app.profile_url === card.profileUrl
  );
}
