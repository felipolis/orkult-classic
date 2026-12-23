import { Injectable } from '@nestjs/common';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';
import { cleanUpLater } from '../albums/albums.service.js';
import { CommentsService } from '../comments/comments.service.js';

/**
 * Someone left Orkult: their albums, photos, videos and shares go, their tags on anyone's
 * photos, their place among chosen friends, and every comment they wrote. The albums of their
 * events go whole, as their events do, with the photos others sent there. Files and the
 * comments on the photos follow by the cleanup.
 */
@Injectable()
export class ErasePerson {
  constructor(
    private readonly pool: Pool,
    private readonly comments: CommentsService,
  ) {}

  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      // Whatever is being written about them now waits for this, then sees them gone.
      await lockPeople(transaction, userId);
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      const { rows } = await transaction.query<{ id: string }>(
        `SELECT id FROM photos
         WHERE owner_id = $1 OR album_id IN (SELECT id FROM albums WHERE owner_id = $1)`,
        [userId],
      );
      await cleanUpLater(
        transaction,
        rows.map(({ id }) => id),
      );
      await transaction.query(
        `DELETE FROM photos
         WHERE owner_id = $1 OR album_id IN (SELECT id FROM albums WHERE owner_id = $1)`,
        [userId],
      );
      await transaction.query('DELETE FROM albums WHERE owner_id = $1', [userId]);
      await transaction.query('DELETE FROM videos WHERE owner_id = $1', [userId]);
      await transaction.query('DELETE FROM share_tries WHERE owner_id = $1', [userId]);
      await transaction.query('DELETE FROM video_settings WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM photo_settings WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM album_viewers WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM tags WHERE person_id = $1 OR tagger_id = $1', [userId]);
    });
    await this.comments.erasePerson(userId);
  }
}
