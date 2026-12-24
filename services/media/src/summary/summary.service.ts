import { Injectable } from '@nestjs/common';
import type { GetSummaryResponse } from '@orkult/contracts/media';
import { RECENT_PHOTOS, RECENT_VIDEOS } from '@orkult/contracts/media-rules';
import { Pool } from 'pg';
import { ALBUM_COLUMNS, AlbumAccess, type AlbumRow, type Viewer } from '../albums/album-access.js';
import { PeopleClient } from '../clients/people.client.js';
import { FileStore } from '../files/file-store.js';
import { PHOTO_COLUMNS, type PhotoRow, presentPhoto } from '../photos/photo-row.js';
import { PhotosService } from '../photos/photos.service.js';
import { VideosService } from '../videos/videos.service.js';

/**
 * What the profile shows of someone's photos and videos, as this viewer may see them: the
 * counters "fotos", "vídeos" and "fotos comigo", and "minhas fotos recentes" and "meus vídeos
 * recentes" (8 and 4, Help 91923, jun/2008). Counted here, where the photos are, so no copy
 * elsewhere can drift.
 */
@Injectable()
export class SummaryService {
  constructor(
    private readonly pool: Pool,
    private readonly access: AlbumAccess,
    private readonly files: FileStore,
    private readonly people: PeopleClient,
    private readonly photos: PhotosService,
    private readonly videos: VideosService,
  ) {}

  async of(ownerId: string, viewer: Viewer): Promise<GetSummaryResponse> {
    const { rows: albums } = await this.pool.query<AlbumRow>(
      `SELECT ${ALBUM_COLUMNS} FROM albums a WHERE a.owner_id = $1`,
      [ownerId],
    );
    const seen = await this.access.seenOf(albums, ownerId, viewer);
    const albumIds = seen.map(({ id }) => id);
    const [{ rows: photos }, { rows: counted }, relation, photosOf] = await Promise.all([
      this.pool.query<PhotoRow>(
        `SELECT ${PHOTO_COLUMNS} FROM photos p
         WHERE p.album_id = ANY($1::uuid[]) AND p.state = 'ready' AND p.claimed
         ORDER BY p.added_at DESC LIMIT $2`,
        [albumIds, RECENT_PHOTOS],
      ),
      this.pool.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM photos
         WHERE album_id = ANY($1::uuid[]) AND state = 'ready' AND claimed`,
        [albumIds],
      ),
      this.people.relation(ownerId, viewer.viewerId),
      this.photos.photosOf(ownerId, viewer),
    ]);
    const videos = await this.videos.list(ownerId, relation, RECENT_VIDEOS);
    return {
      photoCount: counted[0]?.count ?? 0,
      videoCount: videos.total,
      photosOfCount: photosOf.length,
      recentPhotos: await Promise.all(photos.map((photo) => presentPhoto(photo, this.files))),
      recentVideos: videos.videos,
    };
  }
}
