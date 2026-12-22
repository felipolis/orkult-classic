import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import {
  Access,
  type AnswerJoinRequestRequest,
  type AnswerJoinRequestResponse,
  type AnswerOwnershipOfferRequest,
  type AnswerOwnershipOfferResponse,
  type AskValidationRequest,
  type AskValidationResponse,
  type ClaimOwnershipRequest,
  type ClaimOwnershipResponse,
  type CommunitiesServer,
  ContentDenial,
  ContentPrivacy,
  type CreateCommunityRequest,
  type CreateCommunityResponse,
  type CreateEventRequest,
  type CreateEventResponse,
  type CreatePollRequest,
  type CreatePollResponse,
  type CreateTopicRequest,
  type CreateTopicResponse,
  type DeleteCommunityRequest,
  type DeleteCommunityResponse,
  type DeleteEventRequest,
  type DeleteEventResponse,
  type DeletePollRequest,
  type DeletePollResponse,
  type DeletePostRequest,
  type DeletePostResponse,
  type DeleteTopicRequest,
  type DeleteTopicResponse,
  type EditCommunityRequest,
  type EditCommunityResponse,
  type GetCardsRequest,
  type GetCardsResponse,
  type GetCommunityRequest,
  type GetCommunityResponse,
  type GetPendingRequest,
  type GetPendingResponse,
  type GetPollRequest,
  type GetPollResponse,
  type GetTopicRequest,
  type GetTopicResponse,
  type JoinRequest,
  type JoinResponse,
  type LeaveRequest,
  type LeaveResponse,
  type ListCommonCommunitiesRequest,
  type ListCommonCommunitiesResponse,
  type ListCommunitiesOfRequest,
  type ListCommunitiesOfResponse,
  type ListEventsRequest,
  type ListEventsResponse,
  type ListJoinRequestsRequest,
  type ListJoinRequestsResponse,
  type ListMembersRequest,
  type ListMembersResponse,
  type ListMessageRecipientsRequest,
  type ListMessageRecipientsResponse,
  type ListOwnershipOffersRequest,
  type ListOwnershipOffersResponse,
  type ListPollsRequest,
  type ListPollsResponse,
  type ListSearchableCommunitiesResponse,
  type ListSearchableRequest,
  type ListSearchableTopicsResponse,
  type ListTopicsRequest,
  type ListTopicsResponse,
  type OfferOwnershipRequest,
  type OfferOwnershipResponse,
  type ReplyRequest,
  type ReplyResponse,
  type ReportCommunityRequest,
  type ReportResponse,
  type ReportTopicRequest,
  SectionMode,
  type SetModeratorRequest,
  type SetModeratorResponse,
  type SetPhotoRequest,
  type SetPhotoResponse,
  type ValidateRequest,
  type ValidateResponse,
  type VoteRequest,
  type VoteResponse,
} from '@orkult/contracts/communities';
import { CATEGORIES, MAX_POLL_OPTIONS, PER_PAGE } from '@orkult/contracts/community-rules';
import { MAX_REPORT_DETAILS_LENGTH, REASONS_OF } from '@orkult/contracts/moderation-rules';
import { countries } from '@orkult/contracts/people-rules';
import { LANGUAGES } from '@orkult/contracts/profile-fields';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { CommunitiesService } from './communities/communities.service.js';
import { CommunityEventsService } from './community-events/community-events.service.js';
import { ForumService } from './forum/forum.service.js';
import { MembersService } from './members/members.service.js';
import { ValidationsService } from './members/validations.service.js';
import { Reports } from './moderation/reports.js';
import { PhotosService } from './photos/photos.service.js';
import { PollsService } from './polls/polls.service.js';
import { RolesService } from './roles/roles.service.js';
import { SearchableService } from './search/searchable.service.js';

/** Generous: the length rules are denials the site shows, not malformed calls. */
const text = z.string().max(20_000);
const page = z.number().int().min(1).max(10_000).catch(1);
const limit = z.number().int().min(0).max(PER_PAGE);
/** Unix milliseconds of a date people pick: from 1900 to 2200. */
const moment = z.number().int().min(-2_208_988_800_000).max(7_258_118_400_000);

const section = z.literal([
  SectionMode.SECTION_MODE_SHOWN,
  SectionMode.SECTION_MODE_LEFT_ONLY,
  SectionMode.SECTION_MODE_OFF,
]);
const draft = z.object({
  name: text,
  description: text,
  category: z.enum(CATEGORIES),
  language: z.enum(LANGUAGES),
  country: z.enum(countries),
  access: z.literal([Access.ACCESS_OPEN, Access.ACCESS_MODERATED, Access.ACCESS_VALIDATED]),
  emailDomain: z.string().max(320),
  content: z.literal([
    ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
    ContentPrivacy.CONTENT_PRIVACY_MEMBERS,
  ]),
  sections: z.object({ forum: section, polls: section, events: section }),
  news: z.boolean(),
  membersMessage: z.boolean(),
});
const community = { communityId: databaseId };
const createRequest = z.object({ ownerId: databaseId, draft });
const editRequest = z.object({ ownerId: databaseId, ...community, draft });
const photoRequest = z.object({
  ownerId: databaseId,
  ...community,
  image: z.instanceof(Uint8Array),
});
const ownerRequest = z.object({ ownerId: databaseId, ...community });
const getCommunityRequest = z.object({ ...community, viewerId: databaseId.optional() });
const cardsRequest = z.object({ communityIds: z.array(databaseId).max(1_000) });
const userRequest = z.object({ userId: databaseId, ...community });
const askValidationRequest = z.object({ userId: databaseId, ...community, address: text });
const validateRequest = z.object({
  userId: databaseId,
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
const pageRequest = z.object({ ...community, page });
const viewerPageRequest = z.object({ ...community, viewerId: databaseId, page });
const answerJoinRequest = z.object({
  ...community,
  viewerId: databaseId,
  userId: databaseId,
  accept: z.boolean(),
});
const communitiesOfRequest = z.object({ userId: databaseId, page });
const commonRequest = z.object({ userId: databaseId, otherId: databaseId, page });
const moderatorRequest = z.object({
  ownerId: databaseId,
  ...community,
  memberId: databaseId,
  moderator: z.boolean(),
});
const offerRequest = z.object({ ownerId: databaseId, ...community, toId: databaseId });
const pendingRequest = z.object({ userId: databaseId });
const answerOfferRequest = z.object({ userId: databaseId, ...community, accept: z.boolean() });
const listRequest = z.object({ ...community, viewerId: databaseId, page, limit });
const createTopicRequest = z.object({
  ...community,
  authorId: databaseId,
  title: text,
  body: text,
});
const cursor = z
  .discriminatedUnion('$case', [
    z.object({ $case: z.literal('first'), value: z.literal(true) }),
    z.object({ $case: z.literal('last'), value: z.literal(true) }),
    z.object({ $case: z.literal('after'), value: z.uuid() }),
    z.object({ $case: z.literal('before'), value: z.uuid() }),
  ])
  .optional();
const getTopicRequest = z.object({
  topicId: z.uuid(),
  viewerId: databaseId,
  cursor: z.object({ at: cursor }).optional(),
});
const reportCommunityRequest = z.object({
  reporterId: databaseId,
  ...community,
  reason: z
    .enum(Reason)
    .refine((reason) => REASONS_OF[ContentKind.CONTENT_KIND_COMMUNITY].includes(reason)),
  details: z.string().trim().max(MAX_REPORT_DETAILS_LENGTH),
});
const reportTopicRequest = z.object({ reporterId: databaseId, topicId: z.uuid() });
const replyRequest = z.object({ topicId: z.uuid(), authorId: databaseId, body: text });
const deletePostRequest = z.object({ topicId: z.uuid(), postId: z.uuid(), viewerId: databaseId });
const topicRequest = z.object({ topicId: z.uuid(), viewerId: databaseId });
const createPollRequest = z.object({
  ...community,
  authorId: databaseId,
  question: text,
  options: z.array(text).max(MAX_POLL_OPTIONS * 2),
  endsAt: moment.optional(),
});
const pollRequest = z.object({ pollId: z.uuid(), viewerId: databaseId });
const voteRequest = z.object({
  pollId: z.uuid(),
  voterId: databaseId,
  option: z.number().int().min(0).max(MAX_POLL_OPTIONS),
});
const createEventRequest = z.object({
  ...community,
  authorId: databaseId,
  title: text,
  description: text,
  place: text,
  startsAt: moment,
});
const eventRequest = z.object({ eventId: z.uuid(), viewerId: databaseId });

/** An outcome of the contract: what the service made, or why it would not. */
function outcomeOf<Made, Case extends string>(made: Made | ContentDenial, as: Case) {
  return typeof made === 'object'
    ? { $case: as, value: made as Exclude<Made, ContentDenial> }
    : { $case: 'denial' as const, value: made as ContentDenial };
}

/** A page of what the search knows, after the last id of the page before ("" for the first). */
function listSearchableRequest(id: z.ZodType<string>) {
  return z.object({
    afterId: z.union([z.literal(''), id]),
    limit: z.number().int().min(1).max(1_000),
  });
}

/** Receives the gRPC calls of Comunidades, refuses the malformed ones and hands the rest over. */
@Controller()
export class CommunitiesController implements Calls<CommunitiesServer> {
  constructor(
    private readonly communities: CommunitiesService,
    private readonly photos: PhotosService,
    private readonly members: MembersService,
    private readonly validations: ValidationsService,
    private readonly roles: RolesService,
    private readonly forum: ForumService,
    private readonly polls: PollsService,
    private readonly events: CommunityEventsService,
    private readonly searchable: SearchableService,
    private readonly reports: Reports,
  ) {}

  @GrpcMethod('Communities', 'reportCommunity')
  async reportCommunity(request: ReportCommunityRequest): Promise<ReportResponse> {
    const { reporterId, communityId, reason, details } = check(reportCommunityRequest, request);
    return { reported: await this.reports.community(reporterId, communityId, reason, details) };
  }

  @GrpcMethod('Communities', 'reportTopic')
  async reportTopic(request: ReportTopicRequest): Promise<ReportResponse> {
    const { reporterId, topicId } = check(reportTopicRequest, request);
    return { reported: await this.reports.topic(reporterId, topicId) };
  }

  @GrpcMethod('Communities', 'createCommunity')
  async createCommunity(request: CreateCommunityRequest): Promise<CreateCommunityResponse> {
    const { ownerId, draft: checked } = check(createRequest, request);
    const made = await this.communities.create(ownerId, checked);
    return {
      outcome:
        typeof made === 'object'
          ? { $case: 'created', value: made }
          : { $case: 'denial', value: made },
    };
  }

  @GrpcMethod('Communities', 'editCommunity')
  async editCommunity(request: EditCommunityRequest): Promise<EditCommunityResponse> {
    const { ownerId, communityId, draft: checked } = check(editRequest, request);
    const edited = await this.communities.edit(ownerId, communityId, checked);
    return {
      outcome:
        typeof edited === 'object'
          ? { $case: 'edited', value: edited }
          : { $case: 'denial', value: edited },
    };
  }

  @GrpcMethod('Communities', 'setPhoto')
  async setPhoto(request: SetPhotoRequest): Promise<SetPhotoResponse> {
    const { ownerId, communityId, image } = check(photoRequest, request);
    if (image.length === 0) {
      const removed = await this.photos.remove(ownerId, communityId);
      return { outcome: { $case: 'removed', value: removed } };
    }
    const photo = await this.photos.set(ownerId, communityId, Buffer.from(image));
    return {
      outcome:
        typeof photo === 'object'
          ? { $case: 'photo', value: photo }
          : { $case: 'denial', value: photo },
    };
  }

  @GrpcMethod('Communities', 'deleteCommunity')
  async deleteCommunity(request: DeleteCommunityRequest): Promise<DeleteCommunityResponse> {
    const { ownerId, communityId } = check(ownerRequest, request);
    return { deleted: await this.communities.delete(ownerId, communityId) };
  }

  @GrpcMethod('Communities', 'getCommunity')
  async getCommunity(request: GetCommunityRequest): Promise<GetCommunityResponse> {
    const { communityId, viewerId } = check(getCommunityRequest, request);
    return this.communities.get(communityId, viewerId);
  }

  @GrpcMethod('Communities', 'getCards')
  async getCards(request: GetCardsRequest): Promise<GetCardsResponse> {
    const { communityIds } = check(cardsRequest, request);
    return { cards: await this.communities.cards(communityIds) };
  }

  @GrpcMethod('Communities', 'listSearchableCommunities')
  async listSearchableCommunities(
    request: ListSearchableRequest,
  ): Promise<ListSearchableCommunitiesResponse> {
    const { afterId, limit } = check(listSearchableRequest(databaseId), request);
    return { communities: await this.searchable.communities(afterId || undefined, limit) };
  }

  @GrpcMethod('Communities', 'listSearchableTopics')
  async listSearchableTopics(
    request: ListSearchableRequest,
  ): Promise<ListSearchableTopicsResponse> {
    const { afterId, limit } = check(listSearchableRequest(z.uuid()), request);
    return { topics: await this.searchable.topics(afterId || undefined, limit) };
  }

  @GrpcMethod('Communities', 'join')
  async join(request: JoinRequest): Promise<JoinResponse> {
    const { userId, communityId } = check(userRequest, request);
    return { outcome: await this.members.join(userId, communityId) };
  }

  @GrpcMethod('Communities', 'askValidation')
  async askValidation(request: AskValidationRequest): Promise<AskValidationResponse> {
    const { userId, communityId, address } = check(askValidationRequest, request);
    const asked = await this.validations.ask(userId, communityId, address);
    return {
      outcome:
        asked === 'sent' ? { $case: 'sent', value: true } : { $case: 'denial', value: asked },
    };
  }

  @GrpcMethod('Communities', 'validate')
  async validate(request: ValidateRequest): Promise<ValidateResponse> {
    const { userId, token } = check(validateRequest, request);
    return this.validations.validate(userId, token);
  }

  @GrpcMethod('Communities', 'leave')
  async leave(request: LeaveRequest): Promise<LeaveResponse> {
    const { userId, communityId } = check(userRequest, request);
    return { left: await this.members.leave(userId, communityId) };
  }

  @GrpcMethod('Communities', 'listMembers')
  async listMembers(request: ListMembersRequest): Promise<ListMembersResponse> {
    const { communityId, page: number } = check(pageRequest, request);
    return this.members.members(communityId, number);
  }

  @GrpcMethod('Communities', 'listMessageRecipients')
  async listMessageRecipients(
    request: ListMessageRecipientsRequest,
  ): Promise<ListMessageRecipientsResponse> {
    const { communityId, senderId } = check(
      z.object({ communityId: databaseId, senderId: databaseId }),
      request,
    );
    return this.members.messageRecipients(communityId, senderId);
  }

  @GrpcMethod('Communities', 'listJoinRequests')
  async listJoinRequests(request: ListJoinRequestsRequest): Promise<ListJoinRequestsResponse> {
    const { communityId, viewerId, page: number } = check(viewerPageRequest, request);
    return this.members.requests(communityId, viewerId, number);
  }

  @GrpcMethod('Communities', 'answerJoinRequest')
  async answerJoinRequest(request: AnswerJoinRequestRequest): Promise<AnswerJoinRequestResponse> {
    const { communityId, viewerId, userId, accept } = check(answerJoinRequest, request);
    const answer = await this.members.answer(communityId, viewerId, userId, accept);
    return { answered: answer === 'answered', full: answer === 'full' };
  }

  @GrpcMethod('Communities', 'listCommunitiesOf')
  async listCommunitiesOf(request: ListCommunitiesOfRequest): Promise<ListCommunitiesOfResponse> {
    const { userId, page: number } = check(communitiesOfRequest, request);
    return this.communities.communitiesOf(userId, number);
  }

  @GrpcMethod('Communities', 'listCommonCommunities')
  async listCommonCommunities(
    request: ListCommonCommunitiesRequest,
  ): Promise<ListCommonCommunitiesResponse> {
    const { userId, otherId, page: number } = check(commonRequest, request);
    return this.communities.common(userId, otherId, number);
  }

  @GrpcMethod('Communities', 'setModerator')
  async setModerator(request: SetModeratorRequest): Promise<SetModeratorResponse> {
    const { ownerId, communityId, memberId, moderator } = check(moderatorRequest, request);
    const done = await this.roles.setModerator(ownerId, communityId, memberId, moderator);
    return {
      outcome: done === 'done' ? { $case: 'done', value: true } : { $case: 'denial', value: done },
    };
  }

  @GrpcMethod('Communities', 'offerOwnership')
  async offerOwnership(request: OfferOwnershipRequest): Promise<OfferOwnershipResponse> {
    const { ownerId, communityId, toId } = check(offerRequest, request);
    const offered = await this.roles.offer(ownerId, communityId, toId);
    return {
      outcome:
        offered === 'offered'
          ? { $case: 'offered', value: true }
          : { $case: 'denial', value: offered },
    };
  }

  @GrpcMethod('Communities', 'listOwnershipOffers')
  async listOwnershipOffers(
    request: ListOwnershipOffersRequest,
  ): Promise<ListOwnershipOffersResponse> {
    const { userId } = check(pendingRequest, request);
    return { offers: await this.roles.offersTo(userId) };
  }

  @GrpcMethod('Communities', 'answerOwnershipOffer')
  async answerOwnershipOffer(
    request: AnswerOwnershipOfferRequest,
  ): Promise<AnswerOwnershipOfferResponse> {
    const { userId, communityId, accept } = check(answerOfferRequest, request);
    return { answered: await this.roles.answer(userId, communityId, accept) };
  }

  @GrpcMethod('Communities', 'claimOwnership')
  async claimOwnership(request: ClaimOwnershipRequest): Promise<ClaimOwnershipResponse> {
    const { userId, communityId } = check(userRequest, request);
    return { claimed: await this.roles.claim(userId, communityId) };
  }

  @GrpcMethod('Communities', 'getPending')
  async getPending(request: GetPendingRequest): Promise<GetPendingResponse> {
    const { userId } = check(pendingRequest, request);
    return this.roles.pending(userId);
  }

  @GrpcMethod('Communities', 'listTopics')
  async listTopics(request: ListTopicsRequest): Promise<ListTopicsResponse> {
    const { communityId, viewerId, page: number, limit: size } = check(listRequest, request);
    const topics = await this.forum.topics(communityId, viewerId, number, size);
    return { outcome: outcomeOf(topics, 'topics') };
  }

  @GrpcMethod('Communities', 'createTopic')
  async createTopic(request: CreateTopicRequest): Promise<CreateTopicResponse> {
    const { communityId, authorId, title, body } = check(createTopicRequest, request);
    const created = await this.forum.create(communityId, authorId, title, body);
    return { outcome: outcomeOf(created, 'created') };
  }

  @GrpcMethod('Communities', 'getTopic')
  async getTopic(request: GetTopicRequest): Promise<GetTopicResponse> {
    const { topicId, viewerId, cursor: at } = check(getTopicRequest, request);
    const chosen = at?.at;
    const topic = await this.forum.topic(
      topicId,
      viewerId,
      chosen?.$case === 'after' || chosen?.$case === 'before'
        ? chosen
        : { $case: chosen?.$case ?? 'first' },
    );
    return { outcome: outcomeOf(topic, 'topic') };
  }

  @GrpcMethod('Communities', 'reply')
  async reply(request: ReplyRequest): Promise<ReplyResponse> {
    const { topicId, authorId, body } = check(replyRequest, request);
    return { outcome: outcomeOf(await this.forum.reply(topicId, authorId, body), 'posted') };
  }

  @GrpcMethod('Communities', 'deletePost')
  async deletePost(request: DeletePostRequest): Promise<DeletePostResponse> {
    const { topicId, postId, viewerId } = check(deletePostRequest, request);
    return { deleted: await this.forum.deletePost(topicId, postId, viewerId) };
  }

  @GrpcMethod('Communities', 'deleteTopic')
  async deleteTopic(request: DeleteTopicRequest): Promise<DeleteTopicResponse> {
    const { topicId, viewerId } = check(topicRequest, request);
    const communityId = await this.forum.deleteTopic(topicId, viewerId);
    return { deleted: communityId !== undefined, communityId: communityId ?? '' };
  }

  @GrpcMethod('Communities', 'listPolls')
  async listPolls(request: ListPollsRequest): Promise<ListPollsResponse> {
    const { communityId, viewerId, page: number, limit: size } = check(listRequest, request);
    return {
      outcome: outcomeOf(await this.polls.list(communityId, viewerId, number, size), 'polls'),
    };
  }

  @GrpcMethod('Communities', 'createPoll')
  async createPoll(request: CreatePollRequest): Promise<CreatePollResponse> {
    const { communityId, authorId, question, options, endsAt } = check(createPollRequest, request);
    const created = await this.polls.create(communityId, authorId, question, options, endsAt);
    return { outcome: outcomeOf(created, 'created') };
  }

  @GrpcMethod('Communities', 'getPoll')
  async getPoll(request: GetPollRequest): Promise<GetPollResponse> {
    const { pollId, viewerId } = check(pollRequest, request);
    return { outcome: outcomeOf(await this.polls.get(pollId, viewerId), 'poll') };
  }

  @GrpcMethod('Communities', 'vote')
  async vote(request: VoteRequest): Promise<VoteResponse> {
    const { pollId, voterId, option } = check(voteRequest, request);
    return { outcome: await this.polls.vote(pollId, voterId, option) };
  }

  @GrpcMethod('Communities', 'deletePoll')
  async deletePoll(request: DeletePollRequest): Promise<DeletePollResponse> {
    const { pollId, viewerId } = check(pollRequest, request);
    const communityId = await this.polls.delete(pollId, viewerId);
    return { deleted: communityId !== undefined, communityId: communityId ?? '' };
  }

  @GrpcMethod('Communities', 'listEvents')
  async listEvents(request: ListEventsRequest): Promise<ListEventsResponse> {
    const { communityId, viewerId, page: number, limit: size } = check(listRequest, request);
    const events = await this.events.list(communityId, viewerId, number, size);
    return { outcome: outcomeOf(events, 'events') };
  }

  @GrpcMethod('Communities', 'createEvent')
  async createEvent(request: CreateEventRequest): Promise<CreateEventResponse> {
    const { communityId, authorId, ...fields } = check(createEventRequest, request);
    return {
      outcome: outcomeOf(await this.events.create(communityId, authorId, fields), 'created'),
    };
  }

  @GrpcMethod('Communities', 'deleteEvent')
  async deleteEvent(request: DeleteEventRequest): Promise<DeleteEventResponse> {
    const { eventId, viewerId } = check(eventRequest, request);
    const communityId = await this.events.delete(eventId, viewerId);
    return { deleted: communityId !== undefined, communityId: communityId ?? '' };
  }
}
