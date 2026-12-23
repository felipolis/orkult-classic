import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import {
  Access,
  type AddRelatedResponse,
  type AnswerJoinRequestsRequest,
  type AnswerJoinRequestsResponse,
  type AnswerOwnershipOfferRequest,
  type AnswerOwnershipOfferResponse,
  type AskValidationRequest,
  type AskValidationResponse,
  type ChangeRelatedRequest,
  type ClaimOwnershipRequest,
  type ClaimOwnershipResponse,
  type CommentPollRequest,
  type CommentPollResponse,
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
  type DeleteAnonymousPostsRequest,
  type DeleteAnonymousPostsResponse,
  type DeleteCommunityRequest,
  type DeleteCommunityResponse,
  type DeleteEventRequest,
  type DeleteEventResponse,
  type DeletePollCommentRequest,
  type DeletePollCommentResponse,
  type DeletePollRequest,
  type DeletePollResponse,
  type DeletePostRequest,
  type DeletePostResponse,
  type DeleteTopicRequest,
  type DeleteTopicResponse,
  type EditCommunityRequest,
  type EditCommunityResponse,
  type EditEventRequest,
  type EditEventResponse,
  type GetCardsRequest,
  type GetCardsResponse,
  type GetCommunityRequest,
  type GetCommunityResponse,
  type GetEventRequest,
  type GetEventResponse,
  type GetMemberResponse,
  type GetPendingRequest,
  type GetPendingResponse,
  type GetPollRequest,
  type GetPollResponse,
  type GetTopicRequest,
  type GetTopicResponse,
  type InviteFriendsRequest,
  type InviteFriendsResponse,
  type JoinRequest,
  type JoinResponse,
  type LeaveRequest,
  type LeaveResponse,
  type ListBannedRequest,
  type ListBannedResponse,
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
  type ListOutsideRequest,
  type ListOutsideResponse,
  type ListOwnershipOffersRequest,
  type ListOwnershipOffersResponse,
  type ListPollCommentsRequest,
  type ListPollCommentsResponse,
  type ListPollsRequest,
  type ListPollsResponse,
  type ListRelatedRequest,
  type ListRelatedResponse,
  type ListSearchableCommunitiesResponse,
  type ListSearchableRequest,
  type ListSearchableTopicsResponse,
  type ListTopicsRequest,
  type ListTopicsResponse,
  type ManageMemberRequest,
  type ManageMemberResponse,
  type OfferOwnershipRequest,
  type OfferOwnershipResponse,
  type PreviewEventRequest,
  type PreviewEventResponse,
  type RemoveRelatedResponse,
  type ReplyRequest,
  type ReplyResponse,
  type ReportCommunityRequest,
  type ReportResponse,
  type ReportSpamRequest,
  type ReportSpamResponse,
  Role,
  SectionMode,
  type SetPhotoRequest,
  type SetPhotoResponse,
  type SetRoleRequest,
  type SetRoleResponse,
  type ValidateRequest,
  type ValidateResponse,
  type VoteRequest,
  type VoteResponse,
} from '@orkult/contracts/communities';
import {
  CATEGORIES,
  MAX_INVITED,
  MAX_POLL_OPTIONS,
  PER_PAGE,
  REQUESTS_PER_PAGE,
} from '@orkult/contracts/community-rules';
import { MAX_REPORT_DETAILS_LENGTH, REASONS_OF } from '@orkult/contracts/moderation-rules';
import { countries, MAX_FRIENDS } from '@orkult/contracts/people-rules';
import { LANGUAGES } from '@orkult/contracts/profile-fields';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { CommunitiesService } from './communities/communities.service.js';
import { CommunityEventsService } from './community-events/community-events.service.js';
import { ForumService } from './forum/forum.service.js';
import { Sweeps } from './forum/sweeps.js';
import { InvitationsService } from './members/invitations.service.js';
import { ManagingService } from './members/managing.service.js';
import { MembersService } from './members/members.service.js';
import { ValidationsService } from './members/validations.service.js';
import { Reports } from './moderation/reports.js';
import { PhotosService } from './photos/photos.service.js';
import { PollCommentsService } from './polls/poll-comments.service.js';
import { PollsService } from './polls/polls.service.js';
import { RelatedService } from './related/related.service.js';
import { type GivenRole, RolesService } from './roles/roles.service.js';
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
  newsKeywords: text,
  membersMessage: z.boolean(),
  anonymousPosts: z.boolean(),
  htmlFormatting: z.boolean(),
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
const viewerRequest = z.object({ ...community, viewerId: databaseId });
const viewerPageRequest = viewerRequest.extend({ page });
const manageRequest = viewerRequest.extend({ memberId: databaseId });
const answerJoinRequests = viewerRequest.extend({
  userIds: z.array(databaseId).min(1).max(REQUESTS_PER_PAGE),
  accept: z.boolean(),
});
const outsideRequest = z.object({
  ...community,
  inviterId: databaseId,
  friendIds: z.array(databaseId).max(MAX_FRIENDS),
});
const inviteRequest = z.object({
  ...community,
  inviterId: databaseId,
  friendIds: z.array(databaseId).max(MAX_INVITED),
});
const relatedRequest = z.object({ ...community, ownerId: databaseId, relatedId: databaseId });
const communitiesOfRequest = z.object({ userId: databaseId, page });
const commonRequest = z.object({ userId: databaseId, otherId: databaseId, page });
const GIVEN_ROLES: Partial<Record<Role, GivenRole>> = {
  [Role.ROLE_MEMBER]: 'member',
  [Role.ROLE_MODERATOR]: 'moderator',
  [Role.ROLE_CO_OWNER]: 'co-owner',
};
const roleRequest = manageRequest.extend({
  role: z.enum(Role).transform((role, context) => {
    const given = GIVEN_ROLES[role];
    if (given) return given;
    context.addIssue('not a role to give');
    return z.NEVER;
  }),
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
  anonymous: z.boolean(),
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
const reportSpamRequest = z.object({
  reporterId: databaseId,
  kind: z.literal([
    ContentKind.CONTENT_KIND_TOPIC,
    ContentKind.CONTENT_KIND_POLL,
    ContentKind.CONTENT_KIND_COMMUNITY_EVENT,
  ]),
  ids: z.array(z.uuid()).min(1).max(PER_PAGE),
});
const replyRequest = z.object({
  topicId: z.uuid(),
  authorId: databaseId,
  body: text,
  anonymous: z.boolean(),
});
const deletePostRequest = z.object({ topicId: z.uuid(), postId: z.uuid(), viewerId: databaseId });
const topicRequest = z.object({ topicId: z.uuid(), viewerId: databaseId });
const createPollRequest = z.object({
  ...community,
  authorId: databaseId,
  question: text,
  description: text,
  options: z.array(z.object({ text, image: z.instanceof(Uint8Array) })).max(MAX_POLL_OPTIONS * 2),
  endsAt: moment.optional(),
  multiple: z.boolean(),
  openToAll: z.boolean(),
});
const pollRequest = z.object({ pollId: z.uuid(), viewerId: databaseId });
const voteRequest = z.object({
  pollId: z.uuid(),
  voterId: databaseId,
  options: z.array(z.number().int().min(0).max(MAX_POLL_OPTIONS)).max(MAX_POLL_OPTIONS),
  visible: z.boolean(),
});
const pollCommentsRequest = pollRequest.extend({ page });
const commentPollRequest = z.object({ pollId: z.uuid(), authorId: databaseId, body: text });
const deletePollCommentRequest = pollRequest.extend({ commentId: z.uuid() });
const eventFields = { title: text, description: text, place: text, startsAt: moment };
const createEventRequest = z.object({ ...community, authorId: databaseId, ...eventFields });
const editEventRequest = z.object({ eventId: z.uuid(), authorId: databaseId, ...eventFields });
const previewEventRequest = viewerRequest.extend({ description: text });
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
    private readonly managing: ManagingService,
    private readonly invitations: InvitationsService,
    private readonly roles: RolesService,
    private readonly related: RelatedService,
    private readonly forum: ForumService,
    private readonly sweeps: Sweeps,
    private readonly polls: PollsService,
    private readonly pollComments: PollCommentsService,
    private readonly events: CommunityEventsService,
    private readonly searchable: SearchableService,
    private readonly reports: Reports,
  ) {}

  @GrpcMethod('Communities', 'reportCommunity')
  async reportCommunity(request: ReportCommunityRequest): Promise<ReportResponse> {
    const { reporterId, communityId, reason, details } = check(reportCommunityRequest, request);
    return { reported: await this.reports.community(reporterId, communityId, reason, details) };
  }

  @GrpcMethod('Communities', 'reportSpam')
  async reportSpam(request: ReportSpamRequest): Promise<ReportSpamResponse> {
    const { reporterId, kind, ids } = check(reportSpamRequest, request);
    return this.reports.spam(reporterId, kind, ids);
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
    const { communityId, viewerId } = check(viewerRequest, request);
    return this.members.requests(communityId, viewerId);
  }

  @GrpcMethod('Communities', 'answerJoinRequests')
  async answerJoinRequests(
    request: AnswerJoinRequestsRequest,
  ): Promise<AnswerJoinRequestsResponse> {
    const { communityId, viewerId, userIds, accept } = check(answerJoinRequests, request);
    return this.members.answerAll(communityId, viewerId, userIds, accept);
  }

  @GrpcMethod('Communities', 'listOutside')
  async listOutside(request: ListOutsideRequest): Promise<ListOutsideResponse> {
    const { communityId, inviterId, friendIds } = check(outsideRequest, request);
    return { userIds: await this.invitations.outside(communityId, inviterId, friendIds) };
  }

  @GrpcMethod('Communities', 'inviteFriends')
  async inviteFriends(request: InviteFriendsRequest): Promise<InviteFriendsResponse> {
    const { communityId, inviterId, friendIds } = check(inviteRequest, request);
    const invited = await this.invitations.invite(communityId, inviterId, friendIds);
    return {
      outcome:
        typeof invited === 'object'
          ? { $case: 'invited', value: invited.invited }
          : { $case: 'denial', value: invited },
    };
  }

  @GrpcMethod('Communities', 'getMember')
  async getMember(request: ManageMemberRequest): Promise<GetMemberResponse> {
    const { communityId, viewerId, memberId } = check(manageRequest, request);
    return this.managing.get(communityId, viewerId, memberId);
  }

  @GrpcMethod('Communities', 'removeMember')
  async removeMember(request: ManageMemberRequest): Promise<ManageMemberResponse> {
    const { communityId, viewerId, memberId } = check(manageRequest, request);
    return { done: await this.managing.remove(communityId, viewerId, memberId) };
  }

  @GrpcMethod('Communities', 'banMember')
  async banMember(request: ManageMemberRequest): Promise<ManageMemberResponse> {
    const { communityId, viewerId, memberId } = check(manageRequest, request);
    return { done: await this.managing.ban(communityId, viewerId, memberId) };
  }

  @GrpcMethod('Communities', 'unbanMember')
  async unbanMember(request: ManageMemberRequest): Promise<ManageMemberResponse> {
    const { communityId, viewerId, memberId } = check(manageRequest, request);
    return { done: await this.managing.unban(communityId, viewerId, memberId) };
  }

  @GrpcMethod('Communities', 'listBanned')
  async listBanned(request: ListBannedRequest): Promise<ListBannedResponse> {
    const { communityId, viewerId, page: number } = check(viewerPageRequest, request);
    return this.managing.banned(communityId, viewerId, number);
  }

  @GrpcMethod('Communities', 'deletePostsBy')
  async deletePostsBy(request: ManageMemberRequest): Promise<ManageMemberResponse> {
    const { communityId, viewerId, memberId } = check(manageRequest, request);
    return { done: await this.sweeps.postsBy(communityId, viewerId, memberId) };
  }

  @GrpcMethod('Communities', 'deleteAnonymousPosts')
  async deleteAnonymousPosts(
    request: DeleteAnonymousPostsRequest,
  ): Promise<DeleteAnonymousPostsResponse> {
    const { communityId, ownerId } = check(ownerRequest, request);
    return { done: await this.sweeps.anonymousPosts(communityId, ownerId) };
  }

  @GrpcMethod('Communities', 'listRelated')
  async listRelated(request: ListRelatedRequest): Promise<ListRelatedResponse> {
    const { communityId } = check(z.object(community), request);
    return { communities: await this.related.list(communityId) };
  }

  @GrpcMethod('Communities', 'addRelated')
  async addRelated(request: ChangeRelatedRequest): Promise<AddRelatedResponse> {
    const { ownerId, communityId, relatedId } = check(relatedRequest, request);
    const added = await this.related.add(ownerId, communityId, relatedId);
    return {
      outcome:
        added === 'added' ? { $case: 'added', value: true } : { $case: 'denial', value: added },
    };
  }

  @GrpcMethod('Communities', 'removeRelated')
  async removeRelated(request: ChangeRelatedRequest): Promise<RemoveRelatedResponse> {
    const { ownerId, communityId, relatedId } = check(relatedRequest, request);
    return { removed: await this.related.remove(ownerId, communityId, relatedId) };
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

  @GrpcMethod('Communities', 'setRole')
  async setRole(request: SetRoleRequest): Promise<SetRoleResponse> {
    const { viewerId, communityId, memberId, role } = check(roleRequest, request);
    const done = await this.roles.setRole(viewerId, communityId, memberId, role);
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
    const { communityId, authorId, title, body, anonymous } = check(createTopicRequest, request);
    const created = await this.forum.create(communityId, authorId, title, body, anonymous);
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
    const { topicId, authorId, body, anonymous } = check(replyRequest, request);
    const posted = await this.forum.reply(topicId, authorId, body, anonymous);
    return { outcome: outcomeOf(posted, 'posted') };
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
    const { communityId, authorId, ...asked } = check(createPollRequest, request);
    const created = await this.polls.create(communityId, authorId, asked);
    return { outcome: outcomeOf(created, 'created') };
  }

  @GrpcMethod('Communities', 'getPoll')
  async getPoll(request: GetPollRequest): Promise<GetPollResponse> {
    const { pollId, viewerId } = check(pollRequest, request);
    return { outcome: outcomeOf(await this.polls.get(pollId, viewerId), 'poll') };
  }

  @GrpcMethod('Communities', 'vote')
  async vote(request: VoteRequest): Promise<VoteResponse> {
    const { pollId, voterId, options, visible } = check(voteRequest, request);
    return { outcome: await this.polls.vote(pollId, voterId, options, visible) };
  }

  @GrpcMethod('Communities', 'listPollComments')
  async listPollComments(request: ListPollCommentsRequest): Promise<ListPollCommentsResponse> {
    const { pollId, viewerId, page: number } = check(pollCommentsRequest, request);
    return this.pollComments.list(pollId, viewerId, number);
  }

  @GrpcMethod('Communities', 'commentPoll')
  async commentPoll(request: CommentPollRequest): Promise<CommentPollResponse> {
    const { pollId, authorId, body } = check(commentPollRequest, request);
    const written = await this.pollComments.write(pollId, authorId, body);
    return {
      outcome:
        typeof written === 'string'
          ? { $case: 'commented', value: written }
          : { $case: 'denial', value: written },
    };
  }

  @GrpcMethod('Communities', 'deletePollComment')
  async deletePollComment(request: DeletePollCommentRequest): Promise<DeletePollCommentResponse> {
    const { pollId, commentId, viewerId } = check(deletePollCommentRequest, request);
    return { deleted: await this.pollComments.delete(pollId, commentId, viewerId) };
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

  @GrpcMethod('Communities', 'getEvent')
  async getEvent(request: GetEventRequest): Promise<GetEventResponse> {
    const { eventId, viewerId } = check(eventRequest, request);
    return { outcome: outcomeOf(await this.events.get(eventId, viewerId), 'event') };
  }

  @GrpcMethod('Communities', 'editEvent')
  async editEvent(request: EditEventRequest): Promise<EditEventResponse> {
    const { eventId, authorId, ...fields } = check(editEventRequest, request);
    return { outcome: outcomeOf(await this.events.edit(eventId, authorId, fields), 'edited') };
  }

  @GrpcMethod('Communities', 'previewEvent')
  async previewEvent(request: PreviewEventRequest): Promise<PreviewEventResponse> {
    const { communityId, viewerId, description } = check(previewEventRequest, request);
    return { html: await this.events.preview(communityId, viewerId, description) };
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
