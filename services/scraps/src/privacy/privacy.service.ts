import { Injectable } from '@nestjs/common';
import { Reach } from '@orkult/contracts/friends';
import { reaches } from '@orkult/contracts/reach-rules';
import type { Privacy } from '@orkult/contracts/scraps';
import { Pool } from 'pg';
import { PeopleClient } from '../clients/people.client.js';

/** Before anyone chooses: open to everyone, as every scrapbook was until December 2007. */
const OPEN: Privacy = {
  writers: Reach.REACH_EVERYONE,
  readers: Reach.REACH_EVERYONE,
  testimonialReaders: Reach.REACH_EVERYONE,
};

/** The privacy tab, for scraps and testimonials: one row a person, once they choose. */
@Injectable()
export class PrivacyService {
  constructor(
    private readonly pool: Pool,
    private readonly people: PeopleClient,
  ) {}

  /** Whether the viewer may read the owner's scrapbook, or testimonials. Amigos is asked only
   * when the owner closed them to a circle. */
  async allows(
    viewerId: string | undefined,
    ownerId: string,
    what: keyof Privacy,
  ): Promise<boolean> {
    if (viewerId === ownerId) return true;
    const reach = (await this.of(ownerId))[what];
    if (reach === Reach.REACH_EVERYONE) return true;
    return viewerId !== undefined && reaches(reach, await this.people.relation(viewerId, ownerId));
  }

  async of(userId: string): Promise<Privacy> {
    const { rows } = await this.pool.query<Privacy>(
      `SELECT writers, readers, testimonial_readers AS "testimonialReaders"
       FROM privacy WHERE user_id = $1`,
      [userId],
    );
    return rows[0] ?? OPEN;
  }

  async set(userId: string, { writers, readers, testimonialReaders }: Privacy): Promise<void> {
    await this.pool.query(
      // Never for someone already erased: a page left open must not bring a row back.
      `INSERT INTO privacy (user_id, writers, readers, testimonial_readers)
       SELECT $1, $2, $3, $4 WHERE NOT EXISTS (SELECT FROM erased_users WHERE user_id = $1)
       ON CONFLICT (user_id) DO UPDATE SET writers = $2, readers = $3, testimonial_readers = $4`,
      [userId, writers, readers, testimonialReaders],
    );
  }

  /** Someone left Orkult: their choices go with them. */
  async erase(userId: string): Promise<void> {
    await this.pool.query('DELETE FROM privacy WHERE user_id = $1', [userId]);
  }
}
