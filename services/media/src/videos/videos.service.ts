import { randomUUID } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { type Video, VideoDenial, VideosAudience } from '@orkult/contracts/media';
import {
  MAX_VIDEO_DESCRIPTION_LENGTH,
  MAX_VIDEO_TITLE_LENGTH,
  MAX_VIDEOS,
} from '@orkult/contracts/media-rules';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { Relation } from '../clients/people.client.js';
import { tell } from '../events/media-events.js';
import { anyErased } from '../lifecycle/erased.js';
import { YouTube, YouTubeAway, youtubeIdOf } from './youtube.js';

export type VideosAudienceName = 'friends' | 'friends of friends' | 'everyone';

const audiences: Record<VideosAudienceName, VideosAudience> = {
  friends: VideosAudience.VIDEOS_AUDIENCE_FRIENDS,
  'friends of friends': VideosAudience.VIDEOS_AUDIENCE_FRIENDS_OF_FRIENDS,
  everyone: VideosAudience.VIDEOS_AUDIENCE_EVERYONE,
};
export const videosAudienceNames = new Map<VideosAudience, VideosAudienceName>(
  Object.entries(audiences).map(([name, value]) => [value, name as VideosAudienceName]),
);
/** Without a choice, friends: the strictest of 2008 for videos. */
const DEFAULT_AUDIENCE: VideosAudienceName = 'friends';

type VideoRow = {
  id: string;
  ownerId: string;
  youtubeId: string;
  title: string;
  description: string;
  addedAt: Date;
};

const COLUMNS = `id, owner_id::text AS "ownerId", youtube_id AS "youtubeId", title, description,
  added_at AS "addedAt"`;

function present(row: VideoRow): Video {
  return { ...row, addedAt: row.addedAt.getTime() };
}

/** Whether someone with this relation sees videos kept for this audience. */
function seesVideos(relation: Relation, audience: VideosAudienceName): boolean {
  switch (relation) {
    case Relation.RELATION_SELF:
    case Relation.RELATION_FRIEND:
      return true;
    case Relation.RELATION_FRIEND_OF_FRIEND:
      return audience !== 'friends';
    default:
      return audience === 'everyone';
  }
}

/**
 * Favorite videos (fev/2007): the owner pastes an address of YouTube and the title comes from
 * YouTube; title and description can be changed after (TecMundo, set/2008). One key says who
 * sees them all.
 */
@Injectable()
export class VideosService {
  constructor(
    private readonly pool: Pool,
    private readonly youtube: YouTube,
  ) {}

  async add(ownerId: string, url: string): Promise<Video | VideoDenial> {
    const youtubeId = youtubeIdOf(url);
    if (!youtubeId) return VideoDenial.VIDEO_DENIAL_INVALID_URL;
    // Asked before YouTube, so a full list or a repeated video costs no call to it.
    const before = await this.mayAdd(this.pool, ownerId, youtubeId);
    if (before) return before;
    let title: string | undefined;
    try {
      title = await this.youtube.titleOf(youtubeId);
    } catch (error) {
      if (!(error instanceof YouTubeAway)) throw error;
      throw new RpcException({ code: status.UNAVAILABLE, message: 'YouTube did not answer' });
    }
    if (title === undefined) return VideoDenial.VIDEO_DENIAL_NOT_FOUND;
    const shortTitle = title.slice(0, MAX_VIDEO_TITLE_LENGTH);

    return inTransaction(this.pool, async (transaction) => {
      // Two adds at once take turns, so the list never passes its limit.
      await lockPeople(transaction, ownerId);
      if (await anyErased(transaction, ownerId)) return VideoDenial.VIDEO_DENIAL_NOT_FOUND;
      const now = await this.mayAdd(transaction, ownerId, youtubeId);
      if (now) return now;
      const { rows } = await transaction.query<VideoRow>(
        `INSERT INTO videos (id, owner_id, youtube_id, title) VALUES ($1, $2, $3, $4)
         RETURNING ${COLUMNS}`,
        [randomUUID(), ownerId, youtubeId, shortTitle],
      );
      const row = rows[0] as VideoRow;
      await tell(transaction, ownerId, {
        $case: 'videoAdded',
        value: { videoId: row.id, ownerId, title: row.title },
      });
      return present(row);
    });
  }

  async edit(
    ownerId: string,
    videoId: string,
    typedTitle: string,
    typedDescription: string,
  ): Promise<VideoDenial | undefined> {
    const title = typedTitle.trim();
    const description = typedDescription.trim();
    if (!title || title.length > MAX_VIDEO_TITLE_LENGTH) return VideoDenial.VIDEO_DENIAL_TOO_LONG;
    if (description.length > MAX_VIDEO_DESCRIPTION_LENGTH) {
      return VideoDenial.VIDEO_DENIAL_TOO_LONG;
    }
    await this.pool.query(
      'UPDATE videos SET title = $3, description = $4 WHERE id = $1 AND owner_id = $2',
      [videoId, ownerId, title, description],
    );
    return undefined;
  }

  async remove(ownerId: string, videoId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        'DELETE FROM videos WHERE id = $1 AND owner_id = $2',
        [videoId, ownerId],
      );
      if (rowCount === 1) {
        await tell(transaction, ownerId, { $case: 'videoRemoved', value: { videoId, ownerId } });
      }
    });
  }

  async setAudience(ownerId: string, audience: VideosAudienceName): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, ownerId);
      if (await anyErased(transaction, ownerId)) return;
      await transaction.query(
        `INSERT INTO video_settings (user_id, audience) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET audience = excluded.audience`,
        [ownerId, audience],
      );
    });
  }

  async audienceOf(ownerId: string): Promise<VideosAudienceName> {
    const { rows } = await this.pool.query<{ audience: VideosAudienceName }>(
      'SELECT audience FROM video_settings WHERE user_id = $1',
      [ownerId],
    );
    return rows[0]?.audience ?? DEFAULT_AUDIENCE;
  }

  /** The videos as someone with this relation sees them, newest first; the owner also gets the key. */
  async list(
    ownerId: string,
    relation: Relation,
    limit = MAX_VIDEOS,
  ): Promise<{ videos: Video[]; total: number; audience?: VideosAudience }> {
    const audience = await this.audienceOf(ownerId);
    const own = relation === Relation.RELATION_SELF;
    if (!seesVideos(relation, audience)) return { videos: [], total: 0 };
    const { rows } = await this.pool.query<VideoRow & { total: number }>(
      `SELECT ${COLUMNS}, count(*) OVER ()::int AS total FROM videos
       WHERE owner_id = $1 ORDER BY added_at DESC LIMIT $2`,
      [ownerId, limit],
    );
    return {
      videos: rows.map(({ total: _, ...row }) => present(row)),
      total: rows[0]?.total ?? 0,
      ...(own ? { audience: audiences[audience] } : {}),
    };
  }

  private async mayAdd(
    client: Pool | PoolClient,
    ownerId: string,
    youtubeId: string,
  ): Promise<VideoDenial | undefined> {
    const { rows } = await client.query<{ total: number; already: boolean }>(
      `SELECT count(*)::int AS total, bool_or(youtube_id = $2) AS already
       FROM videos WHERE owner_id = $1`,
      [ownerId, youtubeId],
    );
    if (rows[0]?.already) return VideoDenial.VIDEO_DENIAL_ALREADY_ADDED;
    if ((rows[0]?.total ?? 0) >= MAX_VIDEOS) return VideoDenial.VIDEO_DENIAL_TOO_MANY;
    return undefined;
  }
}
