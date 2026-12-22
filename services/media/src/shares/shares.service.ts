import { randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { MAX_EMAIL_LENGTH } from '@orkult/contracts/account-rules';
import { type Share, ShareDenial } from '@orkult/contracts/media';
import { AlbumShared } from '@orkult/contracts/media-events';
import {
  MAX_SHARE_ADDRESSES,
  MAX_SHARE_MESSAGE_LENGTH,
  SHARES_PER_DAY,
} from '@orkult/contracts/media-rules';
import { announce, inTransaction, lockPeople, refuse } from '@orkult/service-kit';
import { Pool } from 'pg';
import { z } from 'zod';
import { shareKeyHash } from '../albums/album-access.js';
import { anyErased } from '../lifecycle/erased.js';

const address = z.string().max(MAX_EMAIL_LENGTH).pipe(z.email());

/**
 * "compartilhar álbum" (dez/2008): an e-mail to each address, written by the owner, with a link
 * that opens that album alone. Each address gets its own secret, so one can be revoked alone.
 */
@Injectable()
export class SharesService {
  constructor(private readonly pool: Pool) {}

  async share(
    ownerId: string,
    albumId: string,
    typed: string[],
    message: string,
  ): Promise<ShareDenial | undefined> {
    const addresses = [...new Set(typed.map((each) => each.trim().toLowerCase()).filter(Boolean))];
    if (addresses.length === 0) return ShareDenial.SHARE_DENIAL_NO_ADDRESS;
    if (addresses.length > MAX_SHARE_ADDRESSES) return ShareDenial.SHARE_DENIAL_TOO_MANY_ADDRESSES;
    if (addresses.some((each) => !address.safeParse(each).success)) {
      return ShareDenial.SHARE_DENIAL_INVALID_ADDRESS;
    }
    if (message.length > MAX_SHARE_MESSAGE_LENGTH) refuse('message too long');

    return inTransaction(this.pool, async (transaction) => {
      // Shares at once take turns, so the day never passes its limit.
      await lockPeople(transaction, ownerId);
      if (await anyErased(transaction, ownerId)) return ShareDenial.SHARE_DENIAL_NO_ALBUM;
      const { rowCount: owned } = await transaction.query(
        // The album of an event is seen as its event is, never through a link.
        `SELECT FROM albums WHERE id = $1 AND owner_id = $2 AND kind <> 'event'`,
        [albumId, ownerId],
      );
      if (!owned) return ShareDenial.SHARE_DENIAL_NO_ALBUM;
      const { rows: tries } = await transaction.query<{ addresses: number }>(
        `INSERT INTO share_tries (owner_id, day, addresses) VALUES ($1, current_date, $2)
         ON CONFLICT (owner_id, day) DO UPDATE SET addresses = share_tries.addresses + $2
         RETURNING addresses`,
        [ownerId, addresses.length],
      );
      if ((tries[0]?.addresses ?? 0) > SHARES_PER_DAY) {
        // Nothing of this share is kept, the count included: the transaction is undone.
        throw new TooManyToday();
      }
      const sharedWith = addresses.map((each) => ({
        address: each,
        linkKey: randomBytes(32).toString('base64url'),
        shareId: randomUUID(),
      }));
      await transaction.query(
        `INSERT INTO shares (id, album_id, address, key_hash)
         SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::text[], $4::bytea[])`,
        [
          sharedWith.map(({ shareId }) => shareId),
          sharedWith.map(() => albumId),
          sharedWith.map(({ address: each }) => each),
          sharedWith.map(({ linkKey }) => shareKeyHash(linkKey)),
        ],
      );
      await announce(transaction, {
        topic: 'media.shares',
        key: ownerId,
        payload: AlbumShared.encode({
          ownerId,
          albumId,
          message: message.trim(),
          sharedWith,
        }).finish(),
      });
      return undefined;
    }).catch((error: unknown) => {
      if (error instanceof TooManyToday) return ShareDenial.SHARE_DENIAL_TOO_MANY_TODAY;
      throw error;
    });
  }

  /** Only to the owner: whom the album was shared with, links revoked left out. */
  async list(ownerId: string, albumId: string): Promise<Share[]> {
    const { rows } = await this.pool.query<{ id: string; address: string; sharedAt: Date }>(
      `SELECT s.id, s.address, s.shared_at AS "sharedAt" FROM shares s
       JOIN albums a ON a.id = s.album_id
       WHERE s.album_id = $1 AND a.owner_id = $2 AND s.revoked_at IS NULL
       ORDER BY s.shared_at DESC`,
      [albumId, ownerId],
    );
    return rows.map(({ id, address: each, sharedAt }) => ({
      id,
      address: each,
      sharedAt: sharedAt.getTime(),
    }));
  }

  async revoke(ownerId: string, shareId: string): Promise<void> {
    await this.pool.query(
      `UPDATE shares s SET revoked_at = now() FROM albums a
       WHERE s.id = $1 AND a.id = s.album_id AND a.owner_id = $2 AND s.revoked_at IS NULL`,
      [shareId, ownerId],
    );
  }
}

class TooManyToday extends Error {}
