import { Injectable } from '@nestjs/common';
import { Reach } from '@orkult/contracts/friends';
import type { PhotoSettings } from '@orkult/contracts/media';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';

type ReachName = 'friends' | 'friends of friends' | 'everyone';

const names: Record<ReachName, Reach> = {
  friends: Reach.REACH_FRIENDS,
  'friends of friends': Reach.REACH_FRIENDS_OF_FRIENDS,
  everyone: Reach.REACH_EVERYONE,
};
const nameOf = new Map<Reach, ReachName>(
  Object.entries(names).map(([name, reach]) => [reach, name as ReachName]),
);

/** Before anyone chooses: "só se comenta foto de amigo" (June 2008), and tagging on. */
const UNCHOSEN: PhotoSettings = { commenters: Reach.REACH_FRIENDS, taggable: true };

/** The privacy tab, for photos: one row a person, once they choose. */
@Injectable()
export class PhotoSettingsService {
  constructor(private readonly pool: Pool) {}

  async of(userId: string): Promise<PhotoSettings> {
    const { rows } = await this.pool.query<{ commenters: ReachName; taggable: boolean }>(
      'SELECT commenters, taggable FROM photo_settings WHERE user_id = $1',
      [userId],
    );
    const row = rows[0];
    return row ? { commenters: names[row.commenters], taggable: row.taggable } : UNCHOSEN;
  }

  async set(userId: string, { commenters, taggable }: PhotoSettings): Promise<void> {
    // Never for someone already erased: a page left open must not bring a row back. Locked as
    // the erasure locks, so one being erased now waits and then finds them gone.
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await transaction.query(
        `INSERT INTO photo_settings (user_id, commenters, taggable)
         SELECT $1, $2, $3 WHERE NOT EXISTS (SELECT FROM erased_users WHERE user_id = $1)
         ON CONFLICT (user_id) DO UPDATE SET commenters = $2, taggable = $3`,
        [userId, nameOf.get(commenters), taggable],
      );
    });
  }
}
