import { Injectable } from '@nestjs/common';
import {
  type Area,
  CommentDenial,
  type GetPhotoResponse,
  type Photo,
  type PhotoComment,
  TagDenial,
} from '@orkult/contracts/media';
import {
  COMMENTS_PER_MINUTE,
  MAX_CAPTION_LENGTH,
  MAX_PHOTO_COMMENT_LENGTH,
} from '@orkult/contracts/media-rules';
import { reaches } from '@orkult/contracts/reach-rules';
import { Flood, type FloodLimit, inTransaction, lockPeople, refuse } from '@orkult/service-kit';
import { Pool } from 'pg';
import { AlbumAccess, type AlbumRow, type Viewer } from '../albums/album-access.js';
import { AlbumsService, cleanUpLater } from '../albums/albums.service.js';
import { PeopleClient } from '../clients/people.client.js';
import { CommentsService } from '../comments/comments.service.js';
import { tell } from '../events/media-events.js';
import { FileStore } from '../files/file-store.js';
import { anyErased } from '../lifecycle/erased.js';
import { TagsService } from '../tags/tags.service.js';
import { lockAlbum } from './lock-album.js';
import { PHOTO_COLUMNS, type PhotoRow, presentPhoto } from './photo-row.js';
import { PhotoSettingsService } from './photo-settings.service.js';

type SeenPhoto = { photo: PhotoRow; album: AlbumRow };

/** "fotos comigo" shows this many, the newest tag first [inferred]. */
const PHOTOS_OF_SHOWN = 200;

const COMMENTS: FloodLimit = {
  name: 'media:comments',
  times: COMMENTS_PER_MINUTE,
  everySeconds: 60,
};

/** One photo: seen with its neighbours, tags and comments; changed and taken away by its owner. */
@Injectable()
export class PhotosService {
  constructor(
    private readonly pool: Pool,
    private readonly albums: AlbumsService,
    private readonly access: AlbumAccess,
    private readonly files: FileStore,
    private readonly tags: TagsService,
    private readonly comments: CommentsService,
    private readonly people: PeopleClient,
    private readonly settings: PhotoSettingsService,
    private readonly flood: Flood,
  ) {}

  /** The photo, ready, in an album this viewer may see; undefined otherwise. */
  async seen(photoId: string, viewer: Viewer): Promise<SeenPhoto | undefined> {
    const { rows } = await this.pool.query<PhotoRow>(
      `SELECT ${PHOTO_COLUMNS} FROM photos p WHERE p.id = $1 AND p.state = 'ready' AND p.claimed`,
      [photoId],
    );
    const photo = rows[0];
    if (!photo) return undefined;
    const album = await this.albums.row(photo.albumId);
    if (!album || !(await this.access.canSee(album, viewer))) return undefined;
    return { photo, album };
  }

  /**
   * A scrap takes its photo: the author's, in their album of scraps, its file arrived. From now
   * on the photo shows there; one never claimed goes away after a day.
   */
  async claimForScrap(authorId: string, photoId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `UPDATE photos p SET claimed = true FROM albums a
       WHERE p.id = $1 AND p.owner_id = $2 AND a.id = p.album_id AND a.kind = 'scraps'
         AND p.state IN ('received', 'ready')`,
      [photoId, authorId],
    );
    return rowCount === 1;
  }

  /**
   * The photos scraps name, each only from its author's album of scraps: a scrap never shows a
   * photo of someone else, nor one of its author's other albums. One still being made comes
   * without files.
   */
  async ofScraps(named: { photoId: string; authorId: string }[], viewerId: string) {
    if (named.length === 0) return [];
    const { rows } = await this.pool.query<PhotoRow>(
      `SELECT ${PHOTO_COLUMNS} FROM photos p
       JOIN unnest($1::uuid[], $2::bigint[]) AS named (photo_id, author_id)
         ON named.photo_id = p.id AND named.author_id = p.owner_id
       JOIN albums a ON a.id = p.album_id AND a.kind = 'scraps'
       WHERE p.state IN ('received', 'ready') AND p.claimed`,
      [named.map(({ photoId }) => photoId), named.map(({ authorId }) => authorId)],
    );
    const albumIds = [...new Set(rows.map(({ albumId }) => albumId))];
    const seenAlbums = new Set<string>();
    await Promise.all(
      albumIds.map(async (albumId) => {
        const album = await this.albums.row(albumId);
        if (album && (await this.access.canSee(album, { viewerId }))) seenAlbums.add(albumId);
      }),
    );
    return Promise.all(
      rows
        .filter(({ albumId }) => seenAlbums.has(albumId))
        .map((row) => presentPhoto(row, this.files)),
    );
  }

  async get(photoId: string, viewer: Viewer, commentsBefore?: string): Promise<GetPhotoResponse> {
    const seen = await this.seen(photoId, viewer);
    if (!seen) {
      return {
        position: 0,
        tags: [],
        comments: [],
        commentTotal: 0,
        olderComments: false,
        mayComment: false,
      };
    }
    const { photo, album } = seen;
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT id FROM photos WHERE album_id = $1 AND state = 'ready' AND claimed
       ORDER BY position, added_at DESC`,
      [album.id],
    );
    const index = rows.findIndex(({ id }) => id === photoId);
    const own = viewer.viewerId === album.ownerId;
    const [shown, shownAlbum, tags, commented, mayComment] = await Promise.all([
      presentPhoto(photo, this.files),
      own ? this.albums.presentOwn(album) : this.albums.present(album),
      this.tags.of(photoId),
      this.comments.of(photoId, commentsBefore),
      viewer.viewerId ? this.mayComment(photo.ownerId, viewer.viewerId) : false,
    ]);
    return {
      photo: shown,
      album: shownAlbum,
      position: index + 1,
      ...(index > 0 ? { previousId: rows[index - 1]?.id } : {}),
      ...(index < rows.length - 1 ? { nextId: rows[index + 1]?.id } : {}),
      tags,
      ...commented,
      mayComment,
    };
  }

  async edit(ownerId: string, photoId: string, typed: string, cover: boolean): Promise<void> {
    const caption = typed.trim();
    if (caption.length > MAX_CAPTION_LENGTH) refuse('caption too long');
    await inTransaction(this.pool, async (transaction) => {
      if (cover) await lockAlbum(transaction, photoId);
      const { rows } = await transaction.query<{ albumId: string }>(
        `UPDATE photos SET caption = $3 WHERE id = $1 AND owner_id = $2
         RETURNING album_id AS "albumId"`,
        [photoId, ownerId, caption],
      );
      const albumId = rows[0]?.albumId ?? refuse('no such photo of this owner');
      // Only the album's owner picks its cover: in an event's album, not whoever sent a photo.
      if (cover) {
        await transaction.query(
          `UPDATE albums SET cover_id = $2 WHERE id = $1 AND owner_id = $3 AND EXISTS
             (SELECT FROM photos WHERE id = $2 AND state = 'ready' AND claimed)`,
          [albumId, photoId, ownerId],
        );
      }
    });
  }

  /** The album is held while it is numbered again, so two moves at once keep a clean order. */
  async move(ownerId: string, photoId: string, position: number): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const album = await lockAlbum(transaction, photoId);
      if (album?.ownerId !== ownerId) refuse('no such photo of this owner');
      const { rows } = await transaction.query<{ id: string; shown: boolean }>(
        `SELECT id, state = 'ready' AND claimed AS shown FROM photos WHERE album_id = $1
         ORDER BY position, added_at DESC`,
        [album.id],
      );
      // The position is the one the page shows, among the photos shown; those still being made
      // stay first, as the newest.
      const shown = rows.filter((row) => row.shown && row.id !== photoId).map(({ id }) => id);
      shown.splice(Math.min(Math.max(position, 1), shown.length + 1) - 1, 0, photoId);
      const waiting = rows.filter((row) => !row.shown && row.id !== photoId).map(({ id }) => id);
      const order = [...waiting, ...shown];
      await transaction.query(
        `UPDATE photos SET position = numbered.position
         FROM unnest($1::uuid[]) WITH ORDINALITY AS numbered (id, position)
         WHERE photos.id = numbered.id`,
        [order],
      );
    });
  }

  /** By whoever sent it, or, in an event's album, by the owner of the event too. */
  async delete(userId: string, photoId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockAlbum(transaction, photoId);
      const { rowCount } = await transaction.query(
        `DELETE FROM photos p USING albums a
         WHERE p.id = $1 AND a.id = p.album_id
           AND (p.owner_id = $2 OR (a.kind = 'event' AND a.owner_id = $2))`,
        [photoId, userId],
      );
      if (rowCount) await cleanUpLater(transaction, [photoId]);
    });
  }

  /** The staff removed it: it goes as when its owner deletes it. Gone already is no error. */
  async removeByStaff(photoId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockAlbum(transaction, photoId);
      const { rowCount } = await transaction.query('DELETE FROM photos WHERE id = $1', [photoId]);
      if (rowCount) await cleanUpLater(transaction, [photoId]);
    });
  }

  /** Marked unsafe by the staff, or no longer. */
  async mark(photoId: string, unsafe: boolean): Promise<void> {
    await this.pool.query('UPDATE photos SET unsafe = $2 WHERE id = $1', [photoId, unsafe]);
  }

  /**
   * "só se comenta foto de amigo" (Help 93142, June 2008), until the owner widens it in the
   * privacy tab (Help 57441, October 2008): always someone who sees the photo.
   */
  async comment(
    authorId: string,
    photoId: string,
    typed: string,
  ): Promise<PhotoComment | CommentDenial> {
    const text = typed.trim();
    if (!text) return CommentDenial.COMMENT_DENIAL_EMPTY;
    if (text.length > MAX_PHOTO_COMMENT_LENGTH) return CommentDenial.COMMENT_DENIAL_TOO_LONG;
    const seen = await this.seen(photoId, { viewerId: authorId });
    if (!seen || !(await this.mayComment(seen.photo.ownerId, authorId))) {
      return CommentDenial.COMMENT_DENIAL_NOT_ALLOWED;
    }
    if (await anyErased(this.pool, authorId, seen.photo.ownerId)) {
      return CommentDenial.COMMENT_DENIAL_NOT_ALLOWED;
    }
    if (await this.flood.tooFast(COMMENTS, authorId)) return CommentDenial.COMMENT_DENIAL_TOO_FAST;
    const written = await this.comments.write(photoId, seen.photo.ownerId, authorId, text);
    // An erase that ran meanwhile did not find this comment: it goes now.
    if (await anyErased(this.pool, authorId, seen.photo.ownerId)) {
      await this.comments.remove(photoId, seen.photo.ownerId, written.id, authorId);
      return CommentDenial.COMMENT_DENIAL_NOT_ALLOWED;
    }
    return written;
  }

  /** Inside the circle the owner lets comment, for someone who already sees the photo. */
  private async mayComment(ownerId: string, authorId: string): Promise<boolean> {
    const [{ commenters }, relation] = await Promise.all([
      this.settings.of(ownerId),
      this.people.relation(ownerId, authorId),
    ]);
    return reaches(commenters, relation);
  }

  /** By its author, or by the photo's owner; anyone else changes nothing. */
  async removeComment(userId: string, photoId: string, commentId: string): Promise<void> {
    const [authorId, { rows }] = await Promise.all([
      this.comments.authorOf(photoId, commentId),
      this.pool.query<{ ownerId: string }>(
        'SELECT owner_id::text AS "ownerId" FROM photos WHERE id = $1',
        [photoId],
      ),
    ]);
    const ownerId = rows[0]?.ownerId;
    // A photo deleted meanwhile takes its comments along.
    if (!authorId || !ownerId || (userId !== authorId && userId !== ownerId)) return;
    await this.comments.remove(photoId, ownerId, commentId, authorId);
  }

  /**
   * The owner and their friends who see the photo tag a friend of their own, or themselves
   * [inferred]; whoever is tagged by someone else hears of it by e-mail ("Tag- that's me!",
   * jun/2008).
   */
  async tag(
    taggerId: string,
    photoId: string,
    personId: string,
    area: Area,
  ): Promise<TagDenial | undefined> {
    if (area.x + area.width > 1.0001 || area.y + area.height > 1.0001) refuse('area off the photo');
    const seen = await this.seen(photoId, { viewerId: taggerId });
    if (!seen || !(await this.people.areClose(seen.photo.ownerId, taggerId))) {
      return TagDenial.TAG_DENIAL_NOT_ALLOWED;
    }
    if (!(await this.people.areClose(taggerId, personId))) return TagDenial.TAG_DENIAL_NOT_FRIENDS;
    if (personId !== taggerId && !(await this.settings.of(personId)).taggable) {
      return TagDenial.TAG_DENIAL_TURNED_OFF;
    }
    return inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, taggerId, personId, seen.photo.ownerId);
      if (await anyErased(transaction, taggerId, personId, seen.photo.ownerId)) {
        return TagDenial.TAG_DENIAL_NOT_ALLOWED;
      }
      const added = await this.tags.add(transaction, photoId, personId, taggerId, area);
      if (!added) return TagDenial.TAG_DENIAL_ALREADY_TAGGED;
      // Someone who cannot open the photo is not sent to it.
      if (personId !== taggerId && (await this.access.canSee(seen.album, { viewerId: personId }))) {
        await tell(transaction, personId, {
          $case: 'tagged',
          value: { photoId, ownerId: seen.photo.ownerId, personId, taggerId },
        });
      }
      return undefined;
    });
  }

  async removeTag(userId: string, photoId: string, personId: string): Promise<void> {
    await this.tags.remove(photoId, personId, userId);
  }

  /** "fotos comigo": the photos this person is tagged in that the viewer may see. */
  async photosOf(personId: string, viewer: Viewer): Promise<Photo[]> {
    const { rows } = await this.pool.query<PhotoRow>(
      `SELECT ${PHOTO_COLUMNS} FROM tags t JOIN photos p ON p.id = t.photo_id
       WHERE t.person_id = $1 AND p.state = 'ready' AND p.claimed
       ORDER BY t.tagged_at DESC LIMIT $2`,
      [personId, PHOTOS_OF_SHOWN],
    );
    // Each album is asked once, however many of its photos have the person.
    const seenAlbums = new Map<string, Promise<boolean>>();
    const seeing = (albumId: string) => {
      let answer = seenAlbums.get(albumId);
      if (!answer) {
        answer = this.albums
          .row(albumId)
          .then((album) => (album ? this.access.canSee(album, viewer) : false));
        seenAlbums.set(albumId, answer);
      }
      return answer;
    };
    const seen = await Promise.all(rows.map((row) => seeing(row.albumId)));
    return Promise.all(
      rows.filter((_, index) => seen[index]).map((row) => presentPhoto(row, this.files)),
    );
  }
}
