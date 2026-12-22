import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { type Upload, UploadDenial } from '@orkult/contracts/media';
import {
  ALBUM_PHOTO_TYPES,
  MAX_ALBUM_PHOTO_BYTES,
  UPLOADS_PER_HOUR,
} from '@orkult/contracts/media-rules';
import { Reason } from '@orkult/contracts/reports';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import type { KindName } from '../albums/album-access.js';
import { tell } from '../events/media-events.js';
import { FileStore } from '../files/file-store.js';
import { anyErased } from '../lifecycle/erased.js';
import { ImageScreening } from '../moderation/image-screening.js';
import { evidenceOf, photoContent, reportPhoto } from '../moderation/report-photo.js';
import { EventsClient } from '../people/events.client.js';
import { PeopleClient } from '../people/people.client.js';
import { lockAlbum } from './lock-album.js';
import { makeSizes } from './sizes.js';

const TYPES = new Set<string>(ALBUM_PHOTO_TYPES);

/**
 * An album of the owner, or their album of scraps, or the album of an event: the last two made
 * the first time they are needed.
 */
export type UploadInto = { albumId: string } | { scrapsAlbum: true } | { eventId: string };

/**
 * Sending photos, in three steps: a row "waiting" and a signed address; the browser sends the
 * file straight to the bucket and says so; the worker reads it and makes the photo ready.
 */
@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  constructor(
    private readonly pool: Pool,
    private readonly files: FileStore,
    private readonly people: PeopleClient,
    private readonly events: EventsClient,
    private readonly screening: ImageScreening,
  ) {}

  async start(
    ownerId: string,
    into: UploadInto,
    contentType: string,
    size: number,
  ): Promise<Upload | UploadDenial> {
    if (!TYPES.has(contentType)) return UploadDenial.UPLOAD_DENIAL_NOT_A_PHOTO;
    if (size > MAX_ALBUM_PHOTO_BYTES) return UploadDenial.UPLOAD_DENIAL_TOO_BIG;
    // Only someone with a profile leaves scraps, and so gets an album for them.
    if ('scrapsAlbum' in into && !(await this.people.hasProfile(ownerId))) {
      return UploadDenial.UPLOAD_DENIAL_NO_ALBUM;
    }
    // The owner of the event and whoever is going add photos to it.
    const event = 'eventId' in into ? await this.events.access(ownerId, into.eventId) : undefined;
    if (event && !event.adds) return UploadDenial.UPLOAD_DENIAL_NO_ALBUM;
    const photoId = randomUUID();
    const started = await inTransaction(this.pool, async (transaction) => {
      // Uploads at once take turns, so the hour never passes its limit. The album of an event is
      // its owner's: nobody makes it again after they left.
      const people = event ? [ownerId, event.ownerId] : [ownerId];
      await lockPeople(transaction, ...people);
      if (await anyErased(transaction, ...people)) return UploadDenial.UPLOAD_DENIAL_NO_ALBUM;
      const albumId =
        'albumId' in into
          ? into.albumId
          : 'eventId' in into && event
            ? await eventAlbumOf(transaction, into.eventId, event.ownerId)
            : await scrapsAlbumOf(transaction, ownerId);
      // Photos reach the album of scraps only through a scrap, which claims them. An event's
      // album takes photos from all those Eventos lets in.
      const { rows: albums } = await transaction.query<{ first: number | null }>(
        `SELECT (SELECT min(position) FROM photos WHERE album_id = a.id) AS first
         FROM albums a WHERE a.id = $1 AND (a.owner_id = $2 OR a.kind = 'event') AND a.kind = $3`,
        [albumId, ownerId, 'albumId' in into ? 'own' : 'eventId' in into ? 'event' : 'scraps'],
      );
      const album = albums[0];
      if (!album) return UploadDenial.UPLOAD_DENIAL_NO_ALBUM;
      const { rows } = await transaction.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM photos
         WHERE owner_id = $1 AND added_at > now() - interval '1 hour'`,
        [ownerId],
      );
      if ((rows[0]?.count ?? 0) >= UPLOADS_PER_HOUR) {
        return UploadDenial.UPLOAD_DENIAL_TOO_MANY_THIS_HOUR;
      }
      // The newest first: before every photo already there.
      await transaction.query(
        `INSERT INTO photos (id, album_id, owner_id, position, state, claimed)
         VALUES ($1, $2, $3, $4, 'waiting', $5)`,
        [photoId, albumId, ownerId, (album.first ?? 1) - 1, !('scrapsAlbum' in into)],
      );
      return undefined;
    });
    if (started !== undefined) return started;
    return { photoId, address: await this.files.uploadAddress(photoId) };
  }

  /** Saying it twice, or for a photo already gone, changes nothing. */
  async finish(ownerId: string, photoId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        `UPDATE photos SET state = 'received'
         WHERE id = $1 AND owner_id = $2 AND state = 'waiting'`,
        [photoId, ownerId],
      );
      if (rowCount)
        await tell(transaction, ownerId, { $case: 'uploaded', value: { photoId, ownerId } });
    });
  }

  /**
   * The worker: reads the original, checks it is a photo of at most 10 MB, makes the sizes and
   * makes the photo ready. A file that is no photo, too big or missing makes it "rejected": the
   * row and its files go with the abandoned ones, after the signed address has long expired.
   * Read twice, the second time finds the photo ready and does nothing.
   */
  async process(photoId: string): Promise<void> {
    const { rows } = await this.pool.query<{ ownerId: string; albumId: string }>(
      `SELECT owner_id::text AS "ownerId", album_id AS "albumId"
       FROM photos WHERE id = $1 AND state = 'received'`,
      [photoId],
    );
    const photo = rows[0];
    if (!photo) return;

    const size = await this.files.originalSize(photoId);
    const original =
      size !== undefined && size <= MAX_ALBUM_PHOTO_BYTES
        ? await this.files.read(photoId, 'original')
        : undefined;
    const sized = original && (await makeSizes(original));
    if (!original || !sized) {
      this.logger.log(`Photo ${photoId} was no photo to keep (${size ?? 'no'} bytes)`);
      await this.reject(photoId);
      return;
    }
    if (await this.screening.isKnownIllegal(original)) {
      await this.refuseIllegal(photoId, photo, original);
      return;
    }
    await this.files.putSizes(photoId, sized.files);
    await inTransaction(this.pool, async (transaction) => {
      await lockAlbum(transaction, photoId);
      const { rows: ready } = await transaction.query<{ albumId: string; kind: KindName }>(
        `UPDATE photos p SET state = 'ready', width = $2, height = $3
         FROM albums a
         WHERE p.id = $1 AND p.state = 'received' AND a.id = p.album_id
         RETURNING p.album_id AS "albumId", a.kind`,
        [photoId, sized.width, sized.height],
      );
      const [{ albumId, kind } = {}] = ready;
      if (!albumId) return;
      // "a 1ª foto vira capa" (Help 86128, 2008), until the owner picks another.
      await transaction.query(
        `UPDATE albums SET updated_at = now(), cover_id = coalesce(cover_id, $2) WHERE id = $1`,
        [albumId, photoId],
      );
      // A photo of a scrap is no news to friends: the scrap itself is.
      if (kind === 'own') {
        await tell(transaction, photo.ownerId, {
          $case: 'photosAdded',
          value: { ownerId: photo.ownerId, albumId, photoIds: [photoId] },
        });
      }
      // Later, not now: the signed address may still bring the file again for a while.
      await transaction.query(
        `INSERT INTO cleanups (kind, target) VALUES ('original', $1) ON CONFLICT DO NOTHING`,
        [photoId],
      );
    });
  }

  private async reject(photoId: string): Promise<void> {
    await this.pool.query(
      `UPDATE photos SET state = 'rejected' WHERE id = $1 AND state = 'received'`,
      [photoId],
    );
  }

  /**
   * A known illegal image: never shown, and reported in the same transaction, with no one as
   * reporter. Its copy lives on in the case, which Moderação holds for the authorities.
   */
  private async refuseIllegal(
    photoId: string,
    { ownerId, albumId }: { ownerId: string; albumId: string },
    original: Buffer,
  ): Promise<void> {
    this.logger.warn(`Photo ${photoId} matched a known illegal image`);
    const image = await evidenceOf(original);
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        `UPDATE photos SET state = 'rejected' WHERE id = $1 AND state = 'received'`,
        [photoId],
      );
      if (!rowCount) return;
      await reportPhoto(transaction, {
        content: photoContent(photoId, ownerId, albumId),
        reporterId: '',
        reason: Reason.REASON_CHILD_ABUSE,
        details: '',
        evidence: { title: '', text: '', image, lines: [] },
        genuineProfileId: '',
      });
    });
  }
}

/**
 * The album of an event; made now, once, if there is none. Two first photos at once make one
 * album: the second insert finds the first.
 */
async function eventAlbumOf(transaction: PoolClient, eventId: string, eventOwnerId: string) {
  await transaction.query(
    `INSERT INTO albums (id, owner_id, kind, title, audience, event_id)
     VALUES ($1, $2, 'event', '', 'everyone', $3)
     ON CONFLICT (event_id) DO NOTHING`,
    [randomUUID(), eventOwnerId, eventId],
  );
  const { rows } = await transaction.query<{ id: string }>(
    'SELECT id FROM albums WHERE event_id = $1',
    [eventId],
  );
  const album = rows[0];
  if (!album) throw new Error('The album of the event was just made');
  return album.id;
}

/** The owner's album of scraps; made now, once, if there is none. The owner is locked already. */
async function scrapsAlbumOf(transaction: PoolClient, ownerId: string): Promise<string> {
  await transaction.query(
    `INSERT INTO albums (id, owner_id, kind, title, audience)
     VALUES ($1, $2, 'scraps', '', 'everyone')
     ON CONFLICT (owner_id) WHERE kind = 'scraps' DO NOTHING`,
    [randomUUID(), ownerId],
  );
  const { rows } = await transaction.query<{ id: string }>(
    `SELECT id FROM albums WHERE owner_id = $1 AND kind = 'scraps'`,
    [ownerId],
  );
  const album = rows[0];
  if (!album) throw new Error('The album of scraps was just made');
  return album.id;
}
