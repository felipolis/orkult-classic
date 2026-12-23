import { Injectable } from '@nestjs/common';
import { type Card, RelatedDenial } from '@orkult/contracts/communities';
import { MAX_RELATED } from '@orkult/contracts/community-rules';
import { inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { holdCommunity, owns } from '../communities/place.js';
import { CARD_COLUMNS, type CardRow, cardOf } from '../communities/rows.js';
import { roleOf } from '../roles/roles.service.js';

/**
 * The related communities shown: those the owner added, then the automatic ones. Each one the
 * owner removed leaves its place empty, for one they add: nothing automatic takes it (Help 13644).
 */
const SHOWN = `
  SELECT related_id::text AS "relatedId" FROM (
    SELECT related_id, choice, position, chosen_at,
      row_number() OVER (PARTITION BY choice ORDER BY position, related_id) AS nth,
      count(*) FILTER (WHERE choice = 'added') OVER () AS added,
      count(*) FILTER (WHERE choice = 'removed') OVER () AS removed
    FROM related_communities WHERE community_id = $1
  ) AS all_of_them
  WHERE choice = 'added' OR (choice = 'automatic' AND nth <= ${MAX_RELATED} - greatest(added, removed))
  ORDER BY choice = 'automatic', CASE WHEN choice = 'added' THEN chosen_at END, position, related_id`;

/** "comunidades relacionadas" on a community's page (Help 13643 and 13644, 2008). */
@Injectable()
export class RelatedService {
  constructor(private readonly pool: Pool) {}

  async list(communityId: string): Promise<Card[]> {
    const ids = await shownOf(this.pool, communityId);
    const { rows } = await this.pool.query<CardRow>(
      `SELECT ${CARD_COLUMNS} FROM communities c WHERE c.id = ANY($1::bigint[])`,
      [ids],
    );
    const byId = new Map(rows.map((row) => [row.id, cardOf(row)]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  async add(
    ownerId: string,
    communityId: string,
    relatedId: string,
  ): Promise<RelatedDenial | 'added'> {
    if (relatedId === communityId) return RelatedDenial.RELATED_DENIAL_NOT_FOUND;
    return inTransaction(this.pool, async (transaction) => {
      if (!(await holdAsOwner(transaction, communityId, ownerId))) {
        return RelatedDenial.RELATED_DENIAL_NOT_OWNER;
      }
      // Held, so it is not deleted before this is written.
      const { rowCount: exists } = await transaction.query(
        'SELECT FROM communities WHERE id = $1 FOR KEY SHARE',
        [relatedId],
      );
      if (exists === 0) return RelatedDenial.RELATED_DENIAL_NOT_FOUND;
      const shown = await shownOf(transaction, communityId);
      if (shown.includes(relatedId)) return 'added';
      if (shown.length >= MAX_RELATED) return RelatedDenial.RELATED_DENIAL_FULL;
      await choose(transaction, communityId, relatedId, 'added');
      return 'added';
    });
  }

  /** One the owner added just goes; an automatic one leaves its place empty. */
  async remove(ownerId: string, communityId: string, relatedId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      if (!(await holdAsOwner(transaction, communityId, ownerId))) return false;
      if (!(await shownOf(transaction, communityId)).includes(relatedId)) return false;
      const { rowCount: added } = await transaction.query(
        `DELETE FROM related_communities
         WHERE community_id = $1 AND related_id = $2 AND choice = 'added'`,
        [communityId, relatedId],
      );
      if (!added) await choose(transaction, communityId, relatedId, 'removed');
      return true;
    });
  }
}

async function shownOf(database: Pool | PoolClient, communityId: string): Promise<string[]> {
  const { rows } = await database.query<{ relatedId: string }>(SHOWN, [communityId]);
  return rows.map(({ relatedId }) => relatedId);
}

async function holdAsOwner(
  transaction: PoolClient,
  communityId: string,
  ownerId: string,
): Promise<boolean> {
  await holdCommunity(transaction, communityId);
  return owns({ role: await roleOf(transaction, communityId, ownerId) });
}

async function choose(
  transaction: PoolClient,
  communityId: string,
  relatedId: string,
  choice: 'added' | 'removed',
): Promise<void> {
  await transaction.query(
    `INSERT INTO related_communities (community_id, related_id, choice) VALUES ($1, $2, $3)
     ON CONFLICT (community_id, related_id) DO UPDATE
     SET choice = excluded.choice, position = 0, chosen_at = now()`,
    [communityId, relatedId, choice],
  );
}
