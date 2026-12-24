import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import { Reach } from '@orkult/contracts/friends';
import {
  type AddVideoRequest,
  type AddVideoResponse,
  AlbumAudience,
  type AlbumSeenByRequest,
  type AlbumSeenByResponse,
  type ClaimScrapPhotoRequest,
  type ClaimScrapPhotoResponse,
  type CommentPhotoRequest,
  type CommentPhotoResponse,
  type CreateAlbumRequest,
  type CreateAlbumResponse,
  type DeleteAlbumRequest,
  type DeleteAlbumResponse,
  type DeletePhotoRequest,
  type DeletePhotoResponse,
  type EditPhotoRequest,
  type EditPhotoResponse,
  type EditVideoRequest,
  type EditVideoResponse,
  type FinishUploadRequest,
  type FinishUploadResponse,
  type GetAlbumRequest,
  type GetAlbumResponse,
  type GetEventAlbumRequest,
  type GetEventAlbumResponse,
  type GetPhotoRequest,
  type GetPhotoResponse,
  type GetPhotoSettingsRequest,
  type GetPhotoSettingsResponse,
  type GetScrapPhotosRequest,
  type GetScrapPhotosResponse,
  type GetSummaryRequest,
  type GetSummaryResponse,
  type LatestCommentsRequest,
  type LatestCommentsResponse,
  type ListAlbumsRequest,
  type ListAlbumsResponse,
  type ListPhotosOfRequest,
  type ListPhotosOfResponse,
  type ListSharesRequest,
  type ListSharesResponse,
  type ListVideosRequest,
  type ListVideosResponse,
  type MediaServer,
  type MovePhotoRequest,
  type MovePhotoResponse,
  type RemoveCommentRequest,
  type RemoveCommentResponse,
  type RemoveTagRequest,
  type RemoveTagResponse,
  type RemoveVideoRequest,
  type RemoveVideoResponse,
  type ReportPhotoRequest,
  type ReportPhotoResponse,
  type RevokeShareRequest,
  type RevokeShareResponse,
  type SetPhotoSettingsRequest,
  type SetPhotoSettingsResponse,
  type SetVideosAudienceRequest,
  type SetVideosAudienceResponse,
  type ShareAlbumRequest,
  type ShareAlbumResponse,
  type StartUploadRequest,
  type StartUploadResponse,
  type TagPhotoRequest,
  type TagPhotoResponse,
  type UpdateAlbumRequest,
  type UpdateAlbumResponse,
  VideosAudience,
} from '@orkult/contracts/media';
import { MAX_REPORT_DETAILS_LENGTH, REASONS_OF } from '@orkult/contracts/moderation-rules';
import { MAX_FRIENDS } from '@orkult/contracts/people-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { AlbumAccess } from './albums/album-access.js';
import { AlbumsService } from './albums/albums.service.js';
import { PeopleClient } from './clients/people.client.js';
import { CommentsService } from './comments/comments.service.js';
import { ReportPhoto } from './moderation/report-photo.js';
import { PhotoSettingsService } from './photos/photo-settings.service.js';
import { PhotosService } from './photos/photos.service.js';
import { UploadService } from './photos/upload.service.js';
import { SharesService } from './shares/shares.service.js';
import { SummaryService } from './summary/summary.service.js';
import { VideosService, videosAudienceNames } from './videos/videos.service.js';

/** Generous: the length rules are denials the site shows, not malformed calls. */
const text = z.string().max(20_000);
const viewer = {
  viewerId: databaseId.optional(),
  /** The secret of a shared link: 32 random bytes, in base64url. */
  shareKey: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/)
    .optional(),
};
const ids = z.array(databaseId).max(5_000);
const draft = z.object({
  title: text,
  description: text,
  audience: z.enum(AlbumAudience).refine((value) => value !== 0),
  chosenIds: ids,
  chosenGroupIds: z.array(databaseId).max(100),
});
const share = z.number().min(0).max(1);
const area = z.object({ x: share, y: share, width: share.positive(), height: share.positive() });

const createAlbumRequest = z.object({ ownerId: databaseId, draft });
const updateAlbumRequest = z.object({ ownerId: databaseId, albumId: z.uuid(), draft });
const ownAlbumRequest = z.object({ ownerId: databaseId, albumId: z.uuid() });
const listAlbumsRequest = z.object({ ownerId: databaseId, ...viewer });
const getAlbumRequest = z
  .object({
    albumId: z.uuid().or(z.literal('')),
    page: z.number().int().min(1).max(1_000_000).optional(),
    ...viewer,
  })
  .refine(({ albumId, shareKey }) => albumId || shareKey, 'no album named');
const startUploadRequest = z.object({
  ownerId: databaseId,
  into: z.discriminatedUnion('$case', [
    z.object({ $case: z.literal('albumId'), value: z.uuid() }),
    z.object({ $case: z.literal('scrapsAlbum'), value: z.literal(true) }),
    z.object({ $case: z.literal('eventId'), value: z.uuid() }),
  ]),
  contentType: z.string().max(100),
  size: z.number().int().min(1),
});
const reportPhotoRequest = z.object({
  reporterId: databaseId,
  photoId: z.uuid(),
  reason: z
    .enum(Reason)
    .refine((reason) => REASONS_OF[ContentKind.CONTENT_KIND_PHOTO].includes(reason)),
  details: z.string().trim().max(MAX_REPORT_DETAILS_LENGTH),
});
const ownPhotoRequest = z.object({ ownerId: databaseId, photoId: z.uuid() });
const getPhotoRequest = z.object({
  photoId: z.uuid(),
  commentsBefore: z.uuid().optional(),
  ...viewer,
});
/** One page of scraps, or one conversation, names at most this many photos. */
const MAX_SCRAP_PHOTOS = 200;
const getScrapPhotosRequest = z.object({
  viewerId: databaseId,
  photos: z.array(z.object({ photoId: z.uuid(), authorId: databaseId })).max(MAX_SCRAP_PHOTOS),
});
const claimScrapPhotoRequest = z.object({ authorId: databaseId, photoId: z.uuid() });
const editPhotoRequest = z.object({
  ownerId: databaseId,
  photoId: z.uuid(),
  caption: text,
  cover: z.boolean(),
});
const movePhotoRequest = z.object({
  ownerId: databaseId,
  photoId: z.uuid(),
  position: z.number().int().min(1),
});
const commentPhotoRequest = z.object({ authorId: databaseId, photoId: z.uuid(), text });
const removeCommentRequest = z.object({
  userId: databaseId,
  photoId: z.uuid(),
  commentId: z.uuid(),
});
const tagPhotoRequest = z.object({
  taggerId: databaseId,
  photoId: z.uuid(),
  personId: databaseId,
  area,
});
const removeTagRequest = z.object({ userId: databaseId, photoId: z.uuid(), personId: databaseId });
const listPhotosOfRequest = z.object({ personId: databaseId, ...viewer });
const shareAlbumRequest = z.object({
  ownerId: databaseId,
  albumId: z.uuid(),
  addresses: z.array(z.string().max(320)).max(100),
  message: text,
});
const revokeShareRequest = z.object({ ownerId: databaseId, shareId: z.uuid() });
const addVideoRequest = z.object({ ownerId: databaseId, url: z.string().max(2_000) });
const editVideoRequest = z.object({
  ownerId: databaseId,
  videoId: z.uuid(),
  title: text,
  description: text,
});
const removeVideoRequest = z.object({ ownerId: databaseId, videoId: z.uuid() });
const listVideosRequest = z.object({ ownerId: databaseId, viewerId: databaseId.optional() });
const setVideosAudienceRequest = z.object({
  ownerId: databaseId,
  audience: z.enum(VideosAudience).refine((value) => value !== 0),
});
const getPhotoSettingsRequest = z.object({ userId: databaseId });
const setPhotoSettingsRequest = z.object({
  userId: databaseId,
  settings: z.object({
    commenters: z.literal([
      Reach.REACH_FRIENDS,
      Reach.REACH_FRIENDS_OF_FRIENDS,
      Reach.REACH_EVERYONE,
    ]),
    taggable: z.boolean(),
  }),
});
const summaryRequest = z.object({ ownerId: databaseId, viewerId: databaseId.optional() });
/** The event page shows a few; "ver todas" opens the album. */
const MAX_EVENT_PHOTOS = 20;
const getEventAlbumRequest = z.object({
  viewerId: databaseId,
  eventId: z.uuid(),
  photoCount: z.number().int().min(0).max(MAX_EVENT_PHOTOS),
});
const albumSeenByRequest = z.object({
  albumId: z.uuid(),
  userIds: z.array(databaseId).max(MAX_FRIENDS),
});

/** Receives the gRPC calls of Mídia, refuses the malformed ones and hands the rest over. */
@Controller()
export class MediaController implements Calls<MediaServer> {
  constructor(
    private readonly albums: AlbumsService,
    private readonly uploads: UploadService,
    private readonly photos: PhotosService,
    private readonly comments: CommentsService,
    private readonly reports: ReportPhoto,
    private readonly shares: SharesService,
    private readonly videos: VideosService,
    private readonly summary: SummaryService,
    private readonly access: AlbumAccess,
    private readonly people: PeopleClient,
    private readonly photoSettings: PhotoSettingsService,
  ) {}

  @GrpcMethod('Media', 'createAlbum')
  async createAlbum(request: CreateAlbumRequest): Promise<CreateAlbumResponse> {
    const { ownerId, draft: typed } = check(createAlbumRequest, request);
    const result = await this.albums.create(ownerId, typed);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'created', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Media', 'updateAlbum')
  async updateAlbum(request: UpdateAlbumRequest): Promise<UpdateAlbumResponse> {
    const { ownerId, albumId, draft: typed } = check(updateAlbumRequest, request);
    const result = await this.albums.update(ownerId, albumId, typed);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'updated', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Media', 'deleteAlbum')
  async deleteAlbum(request: DeleteAlbumRequest): Promise<DeleteAlbumResponse> {
    const { ownerId, albumId } = check(ownAlbumRequest, request);
    await this.albums.delete(ownerId, albumId);
    return {};
  }

  @GrpcMethod('Media', 'listAlbums')
  async listAlbums(request: ListAlbumsRequest): Promise<ListAlbumsResponse> {
    const { ownerId, ...seenBy } = check(listAlbumsRequest, request);
    return { albums: await this.albums.list(ownerId, seenBy) };
  }

  @GrpcMethod('Media', 'getEventAlbum')
  async getEventAlbum(request: GetEventAlbumRequest): Promise<GetEventAlbumResponse> {
    const { viewerId, eventId, photoCount } = check(getEventAlbumRequest, request);
    return this.albums.ofEvent(viewerId, eventId, photoCount);
  }

  @GrpcMethod('Media', 'getAlbum')
  async getAlbum(request: GetAlbumRequest): Promise<GetAlbumResponse> {
    const { albumId, page, ...seenBy } = check(getAlbumRequest, request);
    return this.albums.get(albumId || undefined, seenBy, page);
  }

  @GrpcMethod('Media', 'startUpload')
  async startUpload(request: StartUploadRequest): Promise<StartUploadResponse> {
    const { ownerId, into, contentType, size } = check(startUploadRequest, request);
    const result = await this.uploads.start(
      ownerId,
      into.$case === 'albumId'
        ? { albumId: into.value }
        : into.$case === 'eventId'
          ? { eventId: into.value }
          : { scrapsAlbum: true },
      contentType,
      size,
    );
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'upload', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Media', 'finishUpload')
  async finishUpload(request: FinishUploadRequest): Promise<FinishUploadResponse> {
    const { ownerId, photoId } = check(ownPhotoRequest, request);
    await this.uploads.finish(ownerId, photoId);
    return {};
  }

  @GrpcMethod('Media', 'getPhoto')
  async getPhoto(request: GetPhotoRequest): Promise<GetPhotoResponse> {
    const { photoId, commentsBefore, ...seenBy } = check(getPhotoRequest, request);
    return this.photos.get(photoId, seenBy, commentsBefore);
  }

  @GrpcMethod('Media', 'getScrapPhotos')
  async getScrapPhotos(request: GetScrapPhotosRequest): Promise<GetScrapPhotosResponse> {
    const { viewerId, photos } = check(getScrapPhotosRequest, request);
    return { photos: await this.photos.ofScraps(photos, viewerId) };
  }

  @GrpcMethod('Media', 'claimScrapPhoto')
  async claimScrapPhoto(request: ClaimScrapPhotoRequest): Promise<ClaimScrapPhotoResponse> {
    const { authorId, photoId } = check(claimScrapPhotoRequest, request);
    return { claimed: await this.photos.claimForScrap(authorId, photoId) };
  }

  @GrpcMethod('Media', 'editPhoto')
  async editPhoto(request: EditPhotoRequest): Promise<EditPhotoResponse> {
    const { ownerId, photoId, caption, cover } = check(editPhotoRequest, request);
    await this.photos.edit(ownerId, photoId, caption, cover);
    return {};
  }

  @GrpcMethod('Media', 'movePhoto')
  async movePhoto(request: MovePhotoRequest): Promise<MovePhotoResponse> {
    const { ownerId, photoId, position } = check(movePhotoRequest, request);
    await this.photos.move(ownerId, photoId, position);
    return {};
  }

  @GrpcMethod('Media', 'reportPhoto')
  async reportPhoto(request: ReportPhotoRequest): Promise<ReportPhotoResponse> {
    const { reporterId, photoId, reason, details } = check(reportPhotoRequest, request);
    return { reported: await this.reports.report(reporterId, photoId, reason, details) };
  }

  @GrpcMethod('Media', 'deletePhoto')
  async deletePhoto(request: DeletePhotoRequest): Promise<DeletePhotoResponse> {
    const { ownerId, photoId } = check(ownPhotoRequest, request);
    await this.photos.delete(ownerId, photoId);
    return {};
  }

  @GrpcMethod('Media', 'commentPhoto')
  async commentPhoto(request: CommentPhotoRequest): Promise<CommentPhotoResponse> {
    const { authorId, photoId, text: typed } = check(commentPhotoRequest, request);
    const result = await this.photos.comment(authorId, photoId, typed);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'written', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Media', 'removeComment')
  async removeComment(request: RemoveCommentRequest): Promise<RemoveCommentResponse> {
    const { userId, photoId, commentId } = check(removeCommentRequest, request);
    await this.photos.removeComment(userId, photoId, commentId);
    return {};
  }

  @GrpcMethod('Media', 'latestComments')
  async latestComments(request: LatestCommentsRequest): Promise<LatestCommentsResponse> {
    const ownerId = check(databaseId, request.ownerId);
    return { comments: await this.comments.latestFor(ownerId) };
  }

  @GrpcMethod('Media', 'tagPhoto')
  async tagPhoto(request: TagPhotoRequest): Promise<TagPhotoResponse> {
    const { taggerId, photoId, personId, area: place } = check(tagPhotoRequest, request);
    const denial = await this.photos.tag(taggerId, photoId, personId, place);
    return denial === undefined ? {} : { denial };
  }

  @GrpcMethod('Media', 'removeTag')
  async removeTag(request: RemoveTagRequest): Promise<RemoveTagResponse> {
    const { userId, photoId, personId } = check(removeTagRequest, request);
    await this.photos.removeTag(userId, photoId, personId);
    return {};
  }

  @GrpcMethod('Media', 'listPhotosOf')
  async listPhotosOf(request: ListPhotosOfRequest): Promise<ListPhotosOfResponse> {
    const { personId, ...seenBy } = check(listPhotosOfRequest, request);
    return { photos: await this.photos.photosOf(personId, seenBy) };
  }

  @GrpcMethod('Media', 'shareAlbum')
  async shareAlbum(request: ShareAlbumRequest): Promise<ShareAlbumResponse> {
    const { ownerId, albumId, addresses, message } = check(shareAlbumRequest, request);
    const denial = await this.shares.share(ownerId, albumId, addresses, message);
    return denial === undefined ? {} : { denial };
  }

  @GrpcMethod('Media', 'listShares')
  async listShares(request: ListSharesRequest): Promise<ListSharesResponse> {
    const { ownerId, albumId } = check(ownAlbumRequest, request);
    return { shares: await this.shares.list(ownerId, albumId) };
  }

  @GrpcMethod('Media', 'revokeShare')
  async revokeShare(request: RevokeShareRequest): Promise<RevokeShareResponse> {
    const { ownerId, shareId } = check(revokeShareRequest, request);
    await this.shares.revoke(ownerId, shareId);
    return {};
  }

  @GrpcMethod('Media', 'addVideo')
  async addVideo(request: AddVideoRequest): Promise<AddVideoResponse> {
    const { ownerId, url } = check(addVideoRequest, request);
    const result = await this.videos.add(ownerId, url);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'added', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Media', 'editVideo')
  async editVideo(request: EditVideoRequest): Promise<EditVideoResponse> {
    const { ownerId, videoId, title, description } = check(editVideoRequest, request);
    const denial = await this.videos.edit(ownerId, videoId, title, description);
    return denial === undefined ? {} : { denial };
  }

  @GrpcMethod('Media', 'removeVideo')
  async removeVideo(request: RemoveVideoRequest): Promise<RemoveVideoResponse> {
    const { ownerId, videoId } = check(removeVideoRequest, request);
    await this.videos.remove(ownerId, videoId);
    return {};
  }

  @GrpcMethod('Media', 'listVideos')
  async listVideos(request: ListVideosRequest): Promise<ListVideosResponse> {
    const { ownerId, viewerId } = check(listVideosRequest, request);
    const relation = await this.people.relation(ownerId, viewerId);
    const { videos, audience } = await this.videos.list(ownerId, relation);
    return { videos, ...(audience === undefined ? {} : { audience }) };
  }

  @GrpcMethod('Media', 'setVideosAudience')
  async setVideosAudience(request: SetVideosAudienceRequest): Promise<SetVideosAudienceResponse> {
    const { ownerId, audience } = check(setVideosAudienceRequest, request);
    const name = videosAudienceNames.get(audience);
    if (name) await this.videos.setAudience(ownerId, name);
    return {};
  }

  @GrpcMethod('Media', 'getPhotoSettings')
  async getPhotoSettings(request: GetPhotoSettingsRequest): Promise<GetPhotoSettingsResponse> {
    const { userId } = check(getPhotoSettingsRequest, request);
    return { settings: await this.photoSettings.of(userId) };
  }

  @GrpcMethod('Media', 'setPhotoSettings')
  async setPhotoSettings(request: SetPhotoSettingsRequest): Promise<SetPhotoSettingsResponse> {
    const { userId, settings } = check(setPhotoSettingsRequest, request);
    await this.photoSettings.set(userId, settings);
    return {};
  }

  @GrpcMethod('Media', 'getSummary')
  async getSummary(request: GetSummaryRequest): Promise<GetSummaryResponse> {
    const { ownerId, viewerId } = check(summaryRequest, request);
    return this.summary.of(ownerId, { viewerId });
  }

  @GrpcMethod('Media', 'albumSeenBy')
  async albumSeenBy(request: AlbumSeenByRequest): Promise<AlbumSeenByResponse> {
    const { albumId, userIds } = check(albumSeenByRequest, request);
    return this.access.seenBy(albumId, userIds);
  }
}
