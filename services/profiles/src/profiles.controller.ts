import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import { Relation } from '@orkult/contracts/friends';
import { MAX_REPORT_DETAILS_LENGTH, REASONS_OF } from '@orkult/contracts/moderation-rules';
import { MAX_FRIENDS, MAX_KARMA } from '@orkult/contracts/people-rules';
import { isBox, MAX_BOXES } from '@orkult/contracts/profile-boxes';
import { FIELDS, MAX_ABOUT_LENGTH } from '@orkult/contracts/profile-fields';
import {
  type AddFeedRequest,
  type AddFeedResponse,
  Audience,
  type CreateProfileRequest,
  type CreateProfileResponse,
  CrushList,
  type FriendsMapRequest,
  type FriendsMapResponse,
  type GetCardsRequest,
  type GetCardsResponse,
  type GetCrushMenuRequest,
  type GetCrushMenuResponse,
  type GetFeedItemsRequest,
  type GetFeedItemsResponse,
  type GetGivenRequest,
  type GetGivenResponse,
  type GetListsRequest,
  type GetListsResponse,
  type GetProfileRequest,
  type GetProfileResponse,
  type GetVisitorsRequest,
  type GetVisitorsResponse,
  type InterestedInRequest,
  type InterestedInResponse,
  type ListFansRequest,
  type ListFansResponse,
  type ListSearchableRequest,
  type ListSearchableResponse,
  type ProfilesServer,
  type RateRequest,
  type RateResponse,
  type RecordVisitRequest,
  type RecordVisitResponse,
  type RemoveFeedRequest,
  type RemoveFeedResponse,
  type RemovePhotoRequest,
  type RemovePhotoResponse,
  type ReportProfileRequest,
  type ReportProfileResponse,
  type SeesPageRequest,
  type SeesPageResponse,
  type SendTeaserRequest,
  type SendTeaserResponse,
  type SetFanRequest,
  type SetFanResponse,
  type SetFeedsAudienceRequest,
  type SetFeedsAudienceResponse,
  type SetHidesVisitsRequest,
  type SetHidesVisitsResponse,
  type SetOnListRequest,
  type SetOnListResponse,
  type SetPhotoRequest,
  type SetPhotoResponse,
  type SetStatusRequest,
  type SetStatusResponse,
  type UpcomingBirthdaysRequest,
  type UpcomingBirthdaysResponse,
  type UpdateFieldsRequest,
  type UpdateFieldsResponse,
  type UpdateGeneralRequest,
  type UpdateGeneralResponse,
  type UpdatePageRequest,
  type UpdatePageResponse,
} from '@orkult/contracts/profiles';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { check, databaseId, refuse } from '@orkult/service-kit';
import { z } from 'zod';
import { BirthdaysService } from './birthdays/birthdays.service.js';
import { FriendsClient } from './clients/friends.client.js';
import { CrushesService } from './crushes/crushes.service.js';
import { FeedsService } from './feeds/feeds.service.js';
import { FieldsService } from './fields/fields.service.js';
import { InterestsService } from './fields/interests.service.js';
import { general, type OuterAudience } from './general/fields.js';
import { ProfilesService } from './general/profiles.service.js';
import { ReportProfile } from './moderation/report-profile.js';
import { PageService, pageFor, reducedProfile } from './page/page.service.js';
import { PhotosService } from './photos/photos.service.js';
import { FriendsMapService } from './places/friends-map.service.js';
import { RatingsService } from './ratings/ratings.service.js';
import { StatusService } from './status/status.service.js';
import { canSee, relationOfAudience } from './viewing/audiences.js';
import { VisitsService } from './visits/visits.service.js';

/** The most cards one call may ask for: a page of friends is 20. */
const MOST_CARDS = 100;
const MOST_WORDS = 50;

const createProfileRequest = z.object({
  userId: databaseId,
  general,
  acceptsTerms: z.literal(true),
});
const updateGeneralRequest = z.object({ userId: databaseId, general });
const getProfileRequest = z.object({
  ownerId: databaseId,
  viewerId: databaseId.optional(),
  seenAs: z.enum(Audience).optional(),
});
const reportProfileRequest = z.object({
  reporterId: databaseId,
  profileId: databaseId,
  reason: z
    .enum(Reason)
    .refine((reason) => REASONS_OF[ContentKind.CONTENT_KIND_PROFILE].includes(reason)),
  details: z.string().trim().max(MAX_REPORT_DETAILS_LENGTH),
});
const getCardsRequest = z.object({ userIds: z.array(databaseId).max(MOST_CARDS) });
/** Only letters and digits: the words go into a text search as they are. */
const interestedInRequest = z.object({
  userIds: z.array(databaseId).max(MAX_FRIENDS),
  words: z.array(z.string().regex(/^[\p{L}\p{N}]{1,50}$/u)).max(MOST_WORDS),
});
const listSearchableRequest = z.object({
  afterUserId: z.union([z.literal(''), databaseId]),
  limit: z.number().int().min(1).max(1_000),
});
const upcomingBirthdaysRequest = z.object({
  viewerId: databaseId,
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
});
/** Generous: the length rule itself is a denial the site shows, not a malformed call. */
const score = z.number().int().min(0).max(MAX_KARMA);
const setFanRequest = z.object({ fanId: databaseId, idolId: databaseId, fan: z.boolean() });
const rateRequest = z.object({
  raterId: databaseId,
  ratedId: databaseId,
  trusty: score,
  cool: score,
  sexy: score,
});
/** A page of the friends list has 20. */
const getGivenRequest = z.object({
  raterId: databaseId,
  userIds: z.array(databaseId).max(MOST_CARDS),
});
const recordVisitRequest = z.object({ ownerId: databaseId, visitorId: databaseId });
const getVisitorsRequest = z.object({ ownerId: databaseId });
const setHidesVisitsRequest = z.object({ userId: databaseId, hides: z.boolean() });
const setOnListRequest = z.object({
  ownerId: databaseId,
  personId: databaseId,
  list: z.enum(CrushList),
  on: z.boolean(),
});
const getListsRequest = z.object({ ownerId: databaseId });
const getCrushMenuRequest = z.object({ viewerId: databaseId, ownerId: databaseId });
/** Generous, like the status: the length rule is a denial the site shows. */
const sendTeaserRequest = z.object({
  fromId: databaseId,
  toId: databaseId,
  text: z.string().max(4_000),
});
/** Generous: the address is checked by Perfil, which tells the site what is wrong with it. */
const addFeedRequest = z.object({ userId: databaseId, url: z.string().max(2_000) });
const removeFeedRequest = z.object({ userId: databaseId, feedId: databaseId });
const outerAudience = z.literal([
  Audience.AUDIENCE_FRIENDS,
  Audience.AUDIENCE_FRIENDS_OF_FRIENDS,
  Audience.AUDIENCE_EVERYONE,
]);
const setFeedsAudienceRequest = z.object({ userId: databaseId, audience: outerAudience });
const updatePageRequest = z.object({
  userId: databaseId,
  audience: outerAudience.optional(),
  showsPhotos: z.boolean().optional(),
  showsVideos: z.boolean().optional(),
  birthdayReminders: z.boolean().optional(),
  order: z
    .object({
      boxes: z
        .array(z.string().refine(isBox))
        .max(MAX_BOXES)
        .refine((boxes) => new Set(boxes).size === boxes.length),
    })
    .optional(),
});
const pixels = z.number().int().max(100_000);
const setPhotoRequest = z.object({
  userId: databaseId,
  crop: z
    .object({ left: pixels, top: pixels, width: pixels.min(1), height: pixels.min(1) })
    .optional(),
});
/** Nobody has more fans than friends. */
const seesPageRequest = z.object({ ownerId: databaseId, viewerId: databaseId });
const listFansRequest = z.object({
  idolId: databaseId,
  viewerId: databaseId,
  page: z.number().int().min(1).max(MAX_FRIENDS),
});
const getFeedItemsRequest = z.object({
  ownerId: databaseId,
  viewerId: databaseId.optional(),
  feedId: databaseId,
});
const outerAudiences = {
  [Audience.AUDIENCE_FRIENDS]: 'friends',
  [Audience.AUDIENCE_FRIENDS_OF_FRIENDS]: 'friends of friends',
  [Audience.AUDIENCE_EVERYONE]: 'everyone',
} as const satisfies Record<number, OuterAudience>;
const setStatusRequest = z.object({ userId: databaseId, text: z.string().max(4_000) });
/** Only the shape; Perfil checks each field against profile-fields.ts. */
const updateFieldsRequest = z.object({
  userId: databaseId,
  tab: z.string().max(20),
  fields: z
    .array(
      z.object({
        name: z.string().max(40),
        values: z.array(z.string().max(MAX_ABOUT_LENGTH * 2)).max(40),
      }),
    )
    .max(FIELDS.length),
  keys: z.array(z.object({ key: z.string().max(40), audience: z.enum(Audience) })).max(20),
});

/** Receives the gRPC calls, refuses the malformed ones and hands the rest over. */
@Controller()
export class ProfilesController implements Calls<ProfilesServer> {
  constructor(
    private readonly profiles: ProfilesService,
    private readonly page: PageService,
    private readonly map: FriendsMapService,
    private readonly photos: PhotosService,
    private readonly friends: FriendsClient,
    private readonly status: StatusService,
    private readonly fields: FieldsService,
    private readonly interests: InterestsService,
    private readonly ratings: RatingsService,
    private readonly visits: VisitsService,
    private readonly crushes: CrushesService,
    private readonly feeds: FeedsService,
    private readonly birthdays: BirthdaysService,
    private readonly reports: ReportProfile,
  ) {}

  @GrpcMethod('Profiles', 'interestedIn')
  async interestedIn(request: InterestedInRequest): Promise<InterestedInResponse> {
    const { userIds, words } = check(interestedInRequest, request);
    return { userIds: await this.interests.interestedIn(userIds, words) };
  }

  @GrpcMethod('Profiles', 'reportProfile')
  async reportProfile(request: ReportProfileRequest): Promise<ReportProfileResponse> {
    const { reporterId, profileId, reason, details } = check(reportProfileRequest, request);
    return { reported: await this.reports.report(reporterId, profileId, reason, details) };
  }

  @GrpcMethod('Profiles', 'createProfile')
  async createProfile(request: CreateProfileRequest): Promise<CreateProfileResponse> {
    const checked = check(createProfileRequest, request);
    const result = await this.profiles.create(checked.userId, checked.general);
    return {
      outcome:
        result === 'created' ? { $case: 'created', value: {} } : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'getProfile')
  async getProfile(request: GetProfileRequest): Promise<GetProfileResponse> {
    const { ownerId, viewerId, seenAs } = check(getProfileRequest, request);
    const isOwner = viewerId === ownerId;
    if (seenAs !== undefined && !isOwner) refuse('only the owner sees the profile as others do');

    const relation =
      seenAs === undefined
        ? await this.relationOf(ownerId, viewerId)
        : (relationOfAudience[seenAs] ?? refuse('no such audience'));
    const [general, page, status, shown, fields, feeds] = await Promise.all([
      this.profiles.view(ownerId, relation),
      this.page.read(ownerId),
      this.status.read(ownerId),
      this.ratings.shown(ownerId),
      this.fields.view(ownerId, relation),
      this.feeds.view(ownerId, relation),
    ]);
    if (!general || !page) return {};
    if (!canSee(relation, page.audience)) return { profile: reducedProfile(general, fields) };
    return {
      profile: {
        ...general,
        status,
        ...shown,
        ...fields,
        ...feeds,
        page: pageFor(relation, page),
        reduced: false,
      },
    };
  }

  @GrpcMethod('Profiles', 'updatePage')
  async updatePage(request: UpdatePageRequest): Promise<UpdatePageResponse> {
    const { userId, audience, order, ...shows } = check(updatePageRequest, request);
    await this.page.update(userId, {
      ...shows,
      audience: audience && outerAudiences[audience],
      boxes: order?.boxes,
    });
    return {};
  }

  @GrpcMethod('Profiles', 'friendsMap')
  async friendsMap(request: FriendsMapRequest): Promise<FriendsMapResponse> {
    return { friends: await this.map.of(check(databaseId, request.viewerId)) };
  }

  @GrpcMethod('Profiles', 'seesPage')
  async seesPage(request: SeesPageRequest): Promise<SeesPageResponse> {
    const { ownerId, viewerId } = check(seesPageRequest, request);
    return { sees: (await this.seenBy(ownerId, viewerId)) !== undefined };
  }

  @GrpcMethod('Profiles', 'listFans')
  async listFans(request: ListFansRequest): Promise<ListFansResponse> {
    const { idolId, viewerId, page } = check(listFansRequest, request);
    if ((await this.seenBy(idolId, viewerId)) === undefined) return { fanIds: [], total: 0 };
    return this.ratings.fansOf(idolId, page);
  }

  @GrpcMethod('Profiles', 'updateFields')
  async updateFields(request: UpdateFieldsRequest): Promise<UpdateFieldsResponse> {
    const { userId, tab, fields, keys } = check(updateFieldsRequest, request);
    const result = await this.fields.update(userId, tab, fields, keys);
    return {
      outcome:
        result === 'updated' ? { $case: 'updated', value: {} } : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'setFan')
  async setFan(request: SetFanRequest): Promise<SetFanResponse> {
    const { fanId, idolId, fan } = check(setFanRequest, request);
    const denial = await this.ratings.setFan(fanId, idolId, fan);
    return {
      outcome: denial ? { $case: 'denial', value: denial } : { $case: 'set', value: {} },
    };
  }

  @GrpcMethod('Profiles', 'rate')
  async rate(request: RateRequest): Promise<RateResponse> {
    const { raterId, ratedId, ...given } = check(rateRequest, request);
    const denial = await this.ratings.rate(raterId, ratedId, given);
    return {
      outcome: denial ? { $case: 'denial', value: denial } : { $case: 'rated', value: {} },
    };
  }

  @GrpcMethod('Profiles', 'recordVisit')
  async recordVisit(request: RecordVisitRequest): Promise<RecordVisitResponse> {
    const { ownerId, visitorId } = check(recordVisitRequest, request);
    await this.visits.record(ownerId, visitorId);
    return {};
  }

  @GrpcMethod('Profiles', 'getVisitors')
  async getVisitors(request: GetVisitorsRequest): Promise<GetVisitorsResponse> {
    const { ownerId } = check(getVisitorsRequest, request);
    return this.visits.recent(ownerId);
  }

  @GrpcMethod('Profiles', 'setHidesVisits')
  async setHidesVisits(request: SetHidesVisitsRequest): Promise<SetHidesVisitsResponse> {
    const { userId, hides } = check(setHidesVisitsRequest, request);
    await this.visits.setHides(userId, hides);
    return {};
  }

  @GrpcMethod('Profiles', 'getGiven')
  async getGiven(request: GetGivenRequest): Promise<GetGivenResponse> {
    const { raterId, userIds } = check(getGivenRequest, request);
    return { given: await this.ratings.given(raterId, userIds) };
  }

  @GrpcMethod('Profiles', 'setStatus')
  async setStatus(request: SetStatusRequest): Promise<SetStatusResponse> {
    const { userId, text } = check(setStatusRequest, request);
    const result = await this.status.set(userId, text);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'kept', value: { status: result.status } }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'updateGeneral')
  async updateGeneral(request: UpdateGeneralRequest): Promise<UpdateGeneralResponse> {
    const checked = check(updateGeneralRequest, request);
    const result = await this.profiles.update(checked.userId, checked.general);
    return {
      outcome:
        result === 'updated' ? { $case: 'updated', value: {} } : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'setPhoto')
  async setPhoto(request: SetPhotoRequest): Promise<SetPhotoResponse> {
    const { userId, crop } = check(setPhotoRequest, request);
    const result = await this.photos.set(userId, Buffer.from(request.image), crop);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'card', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'removePhoto')
  async removePhoto(request: RemovePhotoRequest): Promise<RemovePhotoResponse> {
    await this.photos.remove(check(databaseId, request.userId));
    return {};
  }

  @GrpcMethod('Profiles', 'listSearchable')
  async listSearchable(request: ListSearchableRequest): Promise<ListSearchableResponse> {
    const { afterUserId, limit } = check(listSearchableRequest, request);
    return { profiles: await this.profiles.searchable(afterUserId || undefined, limit) };
  }

  @GrpcMethod('Profiles', 'getCards')
  async getCards(request: GetCardsRequest): Promise<GetCardsResponse> {
    const { userIds } = check(getCardsRequest, request);
    return { cards: await this.profiles.cards(userIds) };
  }

  @GrpcMethod('Profiles', 'upcomingBirthdays')
  async upcomingBirthdays(request: UpcomingBirthdaysRequest): Promise<UpcomingBirthdaysResponse> {
    const { viewerId, month, day } = check(upcomingBirthdaysRequest, request);
    return { birthdays: await this.birthdays.upcoming(viewerId, month, day) };
  }

  @GrpcMethod('Profiles', 'setOnList')
  async setOnList(request: SetOnListRequest): Promise<SetOnListResponse> {
    const { ownerId, personId, list, on } = check(setOnListRequest, request);
    const denial = await this.crushes.setOnList(ownerId, personId, list, on);
    return {
      outcome: denial ? { $case: 'denial', value: denial } : { $case: 'set', value: {} },
    };
  }

  @GrpcMethod('Profiles', 'getLists')
  async getLists(request: GetListsRequest): Promise<GetListsResponse> {
    const { ownerId } = check(getListsRequest, request);
    return this.crushes.lists(ownerId);
  }

  @GrpcMethod('Profiles', 'getCrushMenu')
  async getCrushMenu(request: GetCrushMenuRequest): Promise<GetCrushMenuResponse> {
    const { viewerId, ownerId } = check(getCrushMenuRequest, request);
    return this.crushes.menu(viewerId, ownerId);
  }

  @GrpcMethod('Profiles', 'addFeed')
  async addFeed(request: AddFeedRequest): Promise<AddFeedResponse> {
    const { userId, url } = check(addFeedRequest, request);
    const result = await this.feeds.add(userId, url);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'added', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Profiles', 'removeFeed')
  async removeFeed(request: RemoveFeedRequest): Promise<RemoveFeedResponse> {
    const { userId, feedId } = check(removeFeedRequest, request);
    await this.feeds.remove(userId, feedId);
    return {};
  }

  @GrpcMethod('Profiles', 'setFeedsAudience')
  async setFeedsAudience(request: SetFeedsAudienceRequest): Promise<SetFeedsAudienceResponse> {
    const { userId, audience } = check(setFeedsAudienceRequest, request);
    await this.feeds.setAudience(userId, outerAudiences[audience]);
    return {};
  }

  @GrpcMethod('Profiles', 'getFeedItems')
  async getFeedItems(request: GetFeedItemsRequest): Promise<GetFeedItemsResponse> {
    const { ownerId, viewerId, feedId } = check(getFeedItemsRequest, request);
    const relation = await this.seenBy(ownerId, viewerId);
    return relation === undefined ? { items: [] } : this.feeds.items(ownerId, feedId, relation);
  }

  @GrpcMethod('Profiles', 'sendTeaser')
  async sendTeaser(request: SendTeaserRequest): Promise<SendTeaserResponse> {
    const { fromId, toId, text } = check(sendTeaserRequest, request);
    const denial = await this.crushes.tease(fromId, toId, text);
    return {
      outcome: denial ? { $case: 'denial', value: denial } : { $case: 'queued', value: {} },
    };
  }

  /** What the viewer is to the owner, when they may see the whole page. */
  private async seenBy(ownerId: string, viewerId?: string): Promise<Relation | undefined> {
    const [relation, page] = await Promise.all([
      this.relationOf(ownerId, viewerId),
      this.page.read(ownerId),
    ]);
    return page && canSee(relation, page.audience) ? relation : undefined;
  }

  /** What the viewer is to the owner; someone not signed in is a stranger. */
  private async relationOf(ownerId: string, viewerId?: string): Promise<Relation> {
    if (!viewerId) return Relation.RELATION_NONE;
    if (viewerId === ownerId) return Relation.RELATION_SELF;
    return this.friends.relation(viewerId, ownerId);
  }
}
