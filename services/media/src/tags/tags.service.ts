import { Injectable } from '@nestjs/common';
import type { Area, Tag } from '@orkult/contracts/media';
import { Pool, type PoolClient } from 'pg';

type TagRow = {
  personId: string;
  taggerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Where tags are kept. Who may tag or untag is the photos' business. */
@Injectable()
export class TagsService {
  constructor(private readonly pool: Pool) {}

  async of(photoId: string, client: Pool | PoolClient = this.pool): Promise<Tag[]> {
    const { rows } = await client.query<TagRow>(
      `SELECT person_id::text AS "personId", tagger_id::text AS "taggerId", x, y, width, height
       FROM tags WHERE photo_id = $1 ORDER BY tagged_at`,
      [photoId],
    );
    return rows.map(({ personId, taggerId, ...area }) => ({ personId, taggerId, area }));
  }

  /** False when the person was already there. */
  async add(
    transaction: PoolClient,
    photoId: string,
    personId: string,
    taggerId: string,
    area: Area,
  ): Promise<boolean> {
    const { rowCount } = await transaction.query(
      `INSERT INTO tags (photo_id, person_id, tagger_id, x, y, width, height)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
      [photoId, personId, taggerId, area.x, area.y, area.width, area.height],
    );
    return rowCount === 1;
  }

  /** By the person tagged, whoever tagged, or the photo's owner. */
  async remove(photoId: string, personId: string, userId: string): Promise<void> {
    await this.pool.query(
      `DELETE FROM tags t USING photos p
       WHERE t.photo_id = $1 AND t.person_id = $2 AND p.id = t.photo_id
         AND $3 IN (t.person_id, t.tagger_id, p.owner_id)`,
      [photoId, personId, userId],
    );
  }
}
