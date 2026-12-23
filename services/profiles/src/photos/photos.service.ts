import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { MAX_PHOTO_BYTES } from '@orkult/contracts/people-rules';
import { type Card, SetPhotoDenial } from '@orkult/contracts/profiles';
import { type Crop, resize } from '@orkult/public-photos';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { cardOf } from '../general/profiles.service.js';
import { PhotoStore } from './photo-store.js';

/** Far longer than storing two small files takes, so the cleaner never erases one being stored. */
const STORE_TIME_S = 60 * 60;

@Injectable()
export class PhotosService {
  constructor(
    private readonly pool: Pool,
    private readonly store: PhotoStore,
  ) {}

  /**
   * Stores the new photo under a new name and only then points the profile at it. The new one is
   * noted for the cleaner before it is stored, so a failure halfway never leaves it in the
   * bucket for good; pointing the profile at it takes it off the list, and puts the old one on.
   */
  async set(userId: string, image: Buffer, crop?: Crop): Promise<Card | SetPhotoDenial> {
    if (image.length > MAX_PHOTO_BYTES) return SetPhotoDenial.SET_PHOTO_DENIAL_TOO_BIG;
    const sizes = await resize(image, crop);
    if (!sizes) return SetPhotoDenial.SET_PHOTO_DENIAL_NOT_A_PHOTO;

    const photo = randomUUID();
    await this.pool.query(
      `INSERT INTO old_photos (photo, erase_after) VALUES ($1, now() + $2 * interval '1 second')`,
      [photo, STORE_TIME_S],
    );
    await this.store.put(photo, sizes);
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{
        firstName: string;
        lastName: string;
        old: string | null;
        unsafe: boolean;
      }>(
        `SELECT first_name AS "firstName", last_name AS "lastName", photo AS old, unsafe
         FROM general
         WHERE user_id = $1 FOR UPDATE`,
        [userId],
      );
      const profile = rows[0];
      if (!profile) {
        // Stored already, and nobody will point to it: it may go right away.
        await transaction.query('UPDATE old_photos SET erase_after = now() WHERE photo = $1', [
          photo,
        ]);
        return SetPhotoDenial.SET_PHOTO_DENIAL_NO_PROFILE;
      }

      await transaction.query('DELETE FROM old_photos WHERE photo = $1', [photo]);
      if (profile.old) {
        await transaction.query('INSERT INTO old_photos (photo) VALUES ($1)', [profile.old]);
      }
      await transaction.query('UPDATE general SET photo = $2 WHERE user_id = $1', [userId, photo]);
      return cardOf({ ...profile, userId, photo });
    });
  }

  async remove(userId: string): Promise<void> {
    await this.pool.query(
      `WITH previous AS (
         SELECT photo FROM general WHERE user_id = $1 AND photo IS NOT NULL FOR UPDATE
       ), cleared AS (
         UPDATE general SET photo = NULL WHERE user_id = $1 AND photo IS NOT NULL
       )
       INSERT INTO old_photos (photo) SELECT photo FROM previous ON CONFLICT DO NOTHING`,
      [userId],
    );
  }
}
