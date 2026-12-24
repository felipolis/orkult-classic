import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AlbumAudience, AlbumKind } from '@orkult/contracts/media';
import { Pool, type PoolClient } from 'pg';
import { EventsClient } from '../clients/events.client.js';
import { PeopleClient, Relation } from '../clients/people.client.js';

export type AudienceName = 'everyone' | 'friends' | 'chosen';

export const audiences: Record<AudienceName, AlbumAudience> = {
  everyone: AlbumAudience.ALBUM_AUDIENCE_EVERYONE,
  friends: AlbumAudience.ALBUM_AUDIENCE_FRIENDS,
  chosen: AlbumAudience.ALBUM_AUDIENCE_CHOSEN,
};

export type KindName = 'own' | 'scraps' | 'event';

export const kinds: Record<KindName, AlbumKind> = {
  own: AlbumKind.ALBUM_KIND_OWN,
  scraps: AlbumKind.ALBUM_KIND_SCRAPS,
  event: AlbumKind.ALBUM_KIND_EVENT,
};

export type AlbumRow = {
  id: string;
  ownerId: string;
  kind: KindName;
  title: string;
  description: string;
  audience: AudienceName;
  /** Only for the album of an event. */
  eventId: string | null;
  coverId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export const ALBUM_COLUMNS = `a.id, a.owner_id::text AS "ownerId", a.kind, a.title, a.description,
  a.audience, a.event_id AS "eventId", a.cover_id AS "coverId", a.created_at AS "createdAt", a.updated_at AS "updatedAt"`;

/** Who may look: the viewer signed in, or someone holding the secret of a shared link. */
export type Viewer = { viewerId?: string | undefined; shareKey?: string | undefined };

/** The secret of a shared link is kept only as this. */
export function shareKeyHash(key: string): Buffer {
  return createHash('sha256').update(key).digest();
}

/**
 * Who sees an album, as the page "Fotos" of dez/2008 lets its owner choose: everyone, friends,
 * or friends chosen one by one, who stop seeing it when they stop being friends. A shared link
 * opens that album alone, until it is revoked. The album of an event is seen by whoever sees
 * the event, as Eventos says, and never through a link.
 */
@Injectable()
export class AlbumAccess {
  constructor(
    private readonly pool: Pool,
    private readonly people: PeopleClient,
    private readonly events: EventsClient,
  ) {}

  async canSee(album: AlbumRow, viewer: Viewer, client: Pool | PoolClient = this.pool) {
    if (album.eventId) return !!viewer.viewerId && this.events.sees(viewer.viewerId, album.eventId);
    if (viewer.viewerId === album.ownerId) return true;
    const opens = async () =>
      viewer.shareKey !== undefined && (await this.opensWith(album.id, viewer.shareKey, client));
    // Signed out, only a live link to this very album opens it, whatever its audience.
    if (!viewer.viewerId) return opens();
    if (album.audience === 'everyone') return true;
    if (await opens()) return true;
    const relation = await this.people.relation(album.ownerId, viewer.viewerId);
    if (relation !== Relation.RELATION_FRIEND) return false;
    if (album.audience === 'friends') return true;
    const { rowCount } = await client.query(
      'SELECT FROM album_viewers WHERE album_id = $1 AND user_id = $2',
      [album.id, viewer.viewerId],
    );
    return rowCount === 1;
  }

  /**
   * The albums of one owner this viewer sees, without asking Amigos once per album: the
   * relation is the same for all of them. A shared link lists nothing: it opens one album.
   */
  async seenOf(all: AlbumRow[], ownerId: string, viewer: Viewer): Promise<AlbumRow[]> {
    // The albums of events are seen from their events, not among one's albums.
    const rows = all.filter(({ kind }) => kind !== 'event');
    if (!viewer.viewerId) return [];
    if (viewer.viewerId === ownerId) return rows;
    const relation = await this.people.relation(ownerId, viewer.viewerId);
    const friend = relation === Relation.RELATION_FRIEND;
    const chosen = new Set<string>();
    if (friend && rows.some((row) => row.audience === 'chosen')) {
      const { rows: chosenRows } = await this.pool.query<{ albumId: string }>(
        `SELECT album_id AS "albumId" FROM album_viewers
         WHERE user_id = $1 AND album_id = ANY($2::uuid[])`,
        [viewer.viewerId, rows.map((row) => row.id)],
      );
      for (const { albumId } of chosenRows) chosen.add(albumId);
    }
    return rows.filter(
      (row) =>
        row.audience === 'everyone' ||
        (friend && row.audience === 'friends') ||
        (friend && chosen.has(row.id)),
    );
  }

  /**
   * Of these friends of the owner, those who see the album: all of them, or only the chosen.
   * An album of scraps is seen with its scraps, not as an album.
   */
  async seenBy(
    albumId: string,
    friendIds: string[],
  ): Promise<{ userIds: string[]; title: string }> {
    const { rows } = await this.pool.query<{
      title: string;
      audience: AudienceName;
      kind: KindName;
    }>('SELECT title, audience, kind FROM albums WHERE id = $1', [albumId]);
    const [album] = rows;
    if (album?.kind !== 'own') return { userIds: [], title: '' };
    if (album.audience !== 'chosen') return { userIds: friendIds, title: album.title };
    const { rows: chosen } = await this.pool.query<{ id: string }>(
      `SELECT user_id::text AS id FROM album_viewers
       WHERE album_id = $1 AND user_id = ANY($2::bigint[])`,
      [albumId, friendIds],
    );
    return { userIds: chosen.map(({ id }) => id), title: album.title };
  }

  /** The album a shared link opens, while it is not revoked. */
  async sharedBy(key: string): Promise<string | undefined> {
    const { rows } = await this.pool.query<{ albumId: string }>(
      'SELECT album_id AS "albumId" FROM shares WHERE key_hash = $1 AND revoked_at IS NULL',
      [shareKeyHash(key)],
    );
    return rows[0]?.albumId;
  }

  private async opensWith(albumId: string, key: string, client: Pool | PoolClient) {
    const { rowCount } = await client.query(
      'SELECT FROM shares WHERE album_id = $1 AND key_hash = $2 AND revoked_at IS NULL',
      [albumId, shareKeyHash(key)],
    );
    return rowCount === 1;
  }
}
