import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { type Photo, PhotoDenial } from '@orkult/contracts/communities';
import { MAX_COMMUNITY_PHOTO_BYTES } from '@orkult/contracts/community-rules';
import { resize } from '@orkult/public-photos';
import { inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { holdCommunity } from '../communities/place.js';
import { photoOf } from '../communities/rows.js';
import { noteForCleanup } from '../lifecycle/notes.js';
import { PhotoStore } from './photo-store.js';

/** The photo of a community: only its owner and co-owners change it, or take it away. */
@Injectable()
export class PhotosService {
  constructor(
    private readonly pool: Pool,
    private readonly store: PhotoStore,
  ) {}

  /**
   * Stores the new photo under a new name and only then points the community at it. The new one
   * is written down for the cleanup before it is stored, so a failure halfway never leaves it in
   * the bucket for good; pointing the community at it crosses it out, and puts the old one in.
   */
  async set(ownerId: string, communityId: string, image: Buffer): Promise<Photo | PhotoDenial> {
    if (image.length > MAX_COMMUNITY_PHOTO_BYTES) return PhotoDenial.PHOTO_DENIAL_TOO_BIG;
    if (!(await this.photoFor(this.pool, ownerId, communityId))) {
      return PhotoDenial.PHOTO_DENIAL_NOT_OWNER;
    }
    const sizes = await resize(image);
    if (!sizes) return PhotoDenial.PHOTO_DENIAL_NOT_A_PHOTO;

    const photo = randomUUID();
    await this.pool.query(`INSERT INTO cleanups (kind, target) VALUES ('photo', $1)`, [photo]);
    await this.store.put(photo, sizes);
    return inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      const old = await this.photoFor(transaction, ownerId, communityId);
      // Not the owner any more: the photo stays written down, and goes with the cleanup.
      if (!old) return PhotoDenial.PHOTO_DENIAL_NOT_OWNER;
      await transaction.query(`DELETE FROM cleanups WHERE kind = 'photo' AND target = $1`, [photo]);
      await this.replace(transaction, communityId, old.photo, photo);
      return photoOf(photo) as Photo;
    });
  }

  async remove(ownerId: string, communityId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      const old = await this.photoFor(transaction, ownerId, communityId);
      if (!old) return false;
      await this.replace(transaction, communityId, old.photo, null);
      return true;
    });
  }

  private async replace(
    transaction: PoolClient,
    communityId: string,
    old: string | null,
    photo: string | null,
  ): Promise<void> {
    if (old) await noteForCleanup(transaction, 'photo', [old]);
    await transaction.query('UPDATE communities SET photo = $2 WHERE id = $1', [
      communityId,
      photo,
    ]);
  }

  /** The community's photo while this person owns it; undefined otherwise. */
  private async photoFor(
    database: Pool | PoolClient,
    ownerId: string,
    communityId: string,
  ): Promise<{ photo: string | null } | undefined> {
    const { rows } = await database.query<{ photo: string | null }>(
      `SELECT c.photo FROM communities c
       JOIN members m ON m.community_id = c.id AND m.user_id = $2 AND m.role IN ('owner', 'co-owner')
       WHERE c.id = $1`,
      [communityId, ownerId],
    );
    return rows[0];
  }
}
