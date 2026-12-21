import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type Album,
  AlbumAudience,
  AlbumDenial,
  type AlbumDraft,
  type Photo,
} from '@orkult/contracts/media';
import {
  MAX_ALBUM_DESCRIPTION_LENGTH,
  MAX_ALBUM_TITLE_LENGTH,
  MAX_CHOSEN,
} from '@orkult/contracts/media-rules';
import { inTransaction, lockPeople, refuse } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { tell } from '../events/media-events.js';
import { FileStore } from '../files/file-store.js';
import { anyErased } from '../lifecycle/erased.js';
import { PeopleClient } from '../people/people.client.js';
import { PHOTO_COLUMNS, type PhotoRow, presentPhoto } from '../photos/photo-row.js';
import {
  ALBUM_COLUMNS,
  AlbumAccess,
  type AlbumRow,
  type AudienceName,
  audiences,
  kinds,
  type Viewer,
} from './album-access.js';

type Checked = {
  title: string;
  description: string;
  audience: AudienceName;
  chosenIds: string[];
};

const audienceNames = new Map<AlbumAudience, AudienceName>(
  Object.entries(audiences).map(([name, value]) => [value, name as AudienceName]),
);

/** Albums: made, changed and taken away by their owner; listed and opened as each viewer may. */
@Injectable()
export class AlbumsService {
  constructor(
    private readonly pool: Pool,
    private readonly access: AlbumAccess,
    private readonly people: PeopleClient,
    private readonly files: FileStore,
  ) {}

  async create(ownerId: string, draft: AlbumDraft): Promise<Album | AlbumDenial> {
    const checked = await this.check(ownerId, draft);
    if (typeof checked !== 'object') return checked;
    if (!(await this.people.hasProfile(ownerId))) return AlbumDenial.ALBUM_DENIAL_NO_PROFILE;
    const id = randomUUID();
    const made = await inTransaction(this.pool, async (transaction) => {
      // An erasing of the owner waits for this, or this sees it.
      await lockPeople(transaction, ownerId);
      if (await anyErased(transaction, ownerId)) return false;
      await transaction.query(
        `INSERT INTO albums (id, owner_id, title, description, audience)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, ownerId, checked.title, checked.description, checked.audience],
      );
      await setViewers(transaction, id, checked.chosenIds);
      return true;
    });
    if (!made) return AlbumDenial.ALBUM_DENIAL_NO_PROFILE;
    return this.presentOwn((await this.row(id)) ?? refuse('album gone'));
  }

  async update(ownerId: string, albumId: string, draft: AlbumDraft): Promise<Album | AlbumDenial> {
    const checked = await this.check(ownerId, draft);
    if (typeof checked !== 'object') return checked;
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        `UPDATE albums SET title = $3, description = $4, audience = $5, updated_at = now()
         WHERE id = $1 AND owner_id = $2 AND kind = 'own'`,
        [albumId, ownerId, checked.title, checked.description, checked.audience],
      );
      // The album of scraps keeps the site's title and stays seen by everyone.
      if (!rowCount) refuse('no such album of this owner to change');
      await setViewers(transaction, albumId, checked.chosenIds);
    });
    return this.presentOwn((await this.row(albumId)) ?? refuse('album gone'));
  }

  /** Its photos go with it; their files and comments are cleaned up after, by the cleanup. */
  async delete(ownerId: string, albumId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      // Takes turns with the owner's uploads: a photo started now is in the list, or never is.
      await lockPeople(transaction, ownerId);
      const { rows } = await transaction.query<{ id: string }>(
        `SELECT p.id FROM albums a JOIN photos p ON p.album_id = a.id
         WHERE a.id = $1 AND a.owner_id = $2 AND a.kind <> 'event'`,
        [albumId, ownerId],
      );
      await cleanUpLater(
        transaction,
        rows.map(({ id }) => id),
      );
      const { rowCount } = await transaction.query(
        // The album of an event goes only with the event's photos, one by one.
        `DELETE FROM albums WHERE id = $1 AND owner_id = $2 AND kind <> 'event'`,
        [albumId, ownerId],
      );
      if (rowCount === 1) {
        await tell(transaction, ownerId, { $case: 'albumDeleted', value: { albumId, ownerId } });
      }
    });
  }

  async list(ownerId: string, viewer: Viewer): Promise<Album[]> {
    const { rows } = await this.pool.query<AlbumRow>(
      `SELECT ${ALBUM_COLUMNS} FROM albums a WHERE a.owner_id = $1 ORDER BY a.updated_at DESC`,
      [ownerId],
    );
    const seen = await this.access.seenOf(rows, ownerId, viewer);
    const own = viewer.viewerId === ownerId;
    return Promise.all(seen.map((row) => (own ? this.presentOwn(row) : this.present(row))));
  }

  /** The album and its photos in their order; its owner also sees those still processed. */
  /** Without an id, the album the viewer's shared link opens. */
  async get(
    albumId: string | undefined,
    viewer: Viewer,
  ): Promise<{ album?: Album; photos: Photo[] }> {
    const id = albumId ?? (viewer.shareKey && (await this.access.sharedBy(viewer.shareKey)));
    const row = id ? await this.row(id) : undefined;
    if (!row || !(await this.access.canSee(row, viewer))) return { photos: [] };
    const own = viewer.viewerId === row.ownerId;
    // Whoever sent a photo to an event's album sees it while it is being made, as the owner does.
    const { rows } = await this.pool.query<PhotoRow>(
      `SELECT ${PHOTO_COLUMNS} FROM photos p
       WHERE p.album_id = $1 AND p.claimed AND p.state <> 'rejected'
         AND ($2 OR p.state = 'ready' OR p.owner_id = $3)
       ORDER BY p.position, p.added_at DESC`,
      [row.id, own, viewer.viewerId ?? null],
    );
    const [album, photos] = await Promise.all([
      own ? this.presentOwn(row) : this.present(row),
      Promise.all(rows.map((photo) => presentPhoto(photo, this.files))),
    ]);
    return { album, photos };
  }

  /** "fotos do evento": the album, if it has a photo yet, and its newest photos. */
  async ofEvent(viewerId: string, eventId: string, count: number) {
    const { rows: albums } = await this.pool.query<AlbumRow>(
      `SELECT ${ALBUM_COLUMNS} FROM albums a WHERE a.event_id = $1`,
      [eventId],
    );
    const row = albums[0];
    if (!row || !(await this.access.canSee(row, { viewerId }))) return { photos: [] };
    const { rows } = await this.pool.query<PhotoRow>(
      `SELECT ${PHOTO_COLUMNS} FROM photos p
       WHERE p.album_id = $1 AND p.claimed AND p.state = 'ready'
       ORDER BY p.position, p.added_at DESC LIMIT $2`,
      [row.id, count],
    );
    const [album, photos] = await Promise.all([
      this.present(row),
      Promise.all(rows.map((photo) => presentPhoto(photo, this.files))),
    ]);
    return { album, photos };
  }

  async row(albumId: string, client: Pool | PoolClient = this.pool): Promise<AlbumRow | undefined> {
    const { rows } = await client.query<AlbumRow>(
      `SELECT ${ALBUM_COLUMNS} FROM albums a WHERE a.id = $1`,
      [albumId],
    );
    return rows[0];
  }

  /** As anyone but the owner sees it: without who else sees it. */
  async present(row: AlbumRow): Promise<Album> {
    const { rows } = await this.pool.query<{ count: number; cover: string | null }>(
      `SELECT count(*)::int AS count,
         coalesce(
           (SELECT id::text FROM photos WHERE id = $2 AND state = 'ready' AND claimed),
           (SELECT id::text FROM photos WHERE album_id = $1 AND state = 'ready' AND claimed
            ORDER BY added_at LIMIT 1)
         ) AS cover
       FROM photos WHERE album_id = $1 AND state = 'ready' AND claimed`,
      [row.id, row.coverId],
    );
    const { count = 0, cover = null } = rows[0] ?? {};
    const coverUnsafe =
      cover !== null &&
      (await this.pool.query('SELECT FROM photos WHERE id = $1 AND unsafe', [cover])).rowCount ===
        1;
    return {
      id: row.id,
      ownerId: row.ownerId,
      kind: kinds[row.kind],
      ...(row.eventId ? { eventId: row.eventId } : {}),
      title: row.title,
      description: row.description,
      photoCount: count,
      createdAt: row.createdAt.getTime(),
      updatedAt: row.updatedAt.getTime(),
      chosenIds: [],
      ...(cover ? { cover: await this.files.files(cover) } : {}),
      coverUnsafe,
    };
  }

  async presentOwn(row: AlbumRow): Promise<Album> {
    const [album, { rows }] = await Promise.all([
      this.present(row),
      this.pool.query<{ userId: string }>(
        'SELECT user_id::text AS "userId" FROM album_viewers WHERE album_id = $1',
        [row.id],
      ),
    ]);
    return {
      ...album,
      audience: audiences[row.audience],
      chosenIds: rows.map(({ userId }) => userId),
    };
  }

  private async check(ownerId: string, draft: AlbumDraft): Promise<Checked | AlbumDenial> {
    const title = draft.title.trim();
    const description = draft.description.trim();
    if (!title) return AlbumDenial.ALBUM_DENIAL_NO_TITLE;
    if (title.length > MAX_ALBUM_TITLE_LENGTH) return AlbumDenial.ALBUM_DENIAL_TOO_LONG;
    if (description.length > MAX_ALBUM_DESCRIPTION_LENGTH) {
      return AlbumDenial.ALBUM_DENIAL_TOO_LONG;
    }
    const audience = audienceNames.get(draft.audience) ?? refuse('no such audience');
    if (audience !== 'chosen') return { title, description, audience, chosenIds: [] };

    // Groups are taken as they are now; whoever is no friend of the owner is left out.
    const chosenIds = await this.people.friendsAmong(
      ownerId,
      draft.chosenIds,
      draft.chosenGroupIds,
    );
    if (chosenIds.length > MAX_CHOSEN) refuse(`more than ${MAX_CHOSEN} chosen`);
    if (chosenIds.length === 0) return AlbumDenial.ALBUM_DENIAL_NOBODY_CHOSEN;
    return { title, description, audience, chosenIds };
  }
}

async function setViewers(transaction: PoolClient, albumId: string, userIds: string[]) {
  await transaction.query('DELETE FROM album_viewers WHERE album_id = $1', [albumId]);
  if (userIds.length === 0) return;
  await transaction.query(
    'INSERT INTO album_viewers (album_id, user_id) SELECT $1, unnest($2::bigint[])',
    [albumId, userIds],
  );
}

/** The files and comments of these photos go after the transaction, by the cleanup. */
export async function cleanUpLater(transaction: PoolClient, photoIds: string[]): Promise<void> {
  if (photoIds.length === 0) return;
  await transaction.query(
    `INSERT INTO cleanups (kind, target)
     SELECT kind, unnest($1::text[]) FROM (VALUES ('file'), ('comments')) AS kinds (kind)
     ON CONFLICT DO NOTHING`,
    [photoIds],
  );
}
