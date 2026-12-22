import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { languages, MAX_EMAIL_LENGTH } from '@orkult/contracts/account-rules';
import type { Calls } from '@orkult/contracts/calls';
import type {
  AllFriendsRequest,
  AllFriendsResponse,
  AnswerRequestRequest,
  AnswerRequestResponse,
  ChatCandidatesRequest,
  ChatCandidatesResponse,
  CloseFriendsRequest,
  CloseFriendsResponse,
  CreateGroupRequest,
  CreateGroupResponse,
  DeleteGroupRequest,
  DeleteGroupResponse,
  FriendsAmongRequest,
  FriendsAmongResponse,
  FriendsBoxRequest,
  FriendsBoxResponse,
  FriendsServer,
  GetRelationRequest,
  GetRelationResponse,
  IgnoreRequest,
  IgnoreResponse,
  InviteRequest,
  InviteResponse,
  ListFriendsRequest,
  ListFriendsResponse,
  ListGroupsRequest,
  ListGroupsResponse,
  ListIgnoredRequest,
  ListIgnoredResponse,
  ListRequestsRequest,
  ListRequestsResponse,
  RelationsAmongRequest,
  RelationsAmongResponse,
  RemoveFriendRequest,
  RemoveFriendResponse,
  RenameGroupRequest,
  RenameGroupResponse,
  RequestFriendshipRequest,
  RequestFriendshipResponse,
  SetFriendGroupsRequest,
  SetFriendGroupsResponse,
  StopIgnoringRequest,
  StopIgnoringResponse,
  WhoIgnoresRequest,
  WhoIgnoresResponse,
} from '@orkult/contracts/friends';
import {
  MAX_FRIENDS,
  MAX_GROUP_NAME_LENGTH,
  MAX_GROUPS,
  MAX_REQUEST_MESSAGE_LENGTH,
} from '@orkult/contracts/people-rules';
import { check, databaseId, refuse } from '@orkult/service-kit';
import { z } from 'zod';
import { FriendshipsService } from './friendships/friendships.service.js';
import { GroupsService } from './groups/groups.service.js';
import { IgnoresService } from './ignores/ignores.service.js';
import { InvitationsService } from './invitations/invitations.service.js';
import { RelationService } from './relation/relation.service.js';
import { RequestsService } from './requests/requests.service.js';

const groupIds = z.array(databaseId).max(MAX_GROUPS);
const groupName = z.string().trim().min(1).max(MAX_GROUP_NAME_LENGTH);

const requestFriendshipRequest = z
  .object({
    fromUserId: databaseId,
    toUserId: databaseId,
    message: z.string().trim().max(MAX_REQUEST_MESSAGE_LENGTH),
  })
  .refine((request) => request.fromUserId !== request.toUserId, 'nobody is their own friend');
const removeFriendRequest = z
  .object({ userId: databaseId, friendId: databaseId })
  .refine((request) => request.userId !== request.friendId, 'the same person twice');
const ignoreRequest = z
  .object({ userId: databaseId, ignoredId: databaseId })
  .refine((request) => request.userId !== request.ignoredId, 'nobody ignores themselves');
const answerRequestRequest = z.object({
  userId: databaseId,
  fromUserId: databaseId,
  accept: z.boolean(),
  groupIds,
});
const friendsAmongRequest = z.object({
  ownerId: databaseId,
  userIds: z.array(databaseId).max(5_000),
  groupIds: z.array(databaseId).max(100),
});
const relationsAmongRequest = z.object({
  viewerId: databaseId,
  userIds: z.array(databaseId).max(200),
});
const allFriendsRequest = z.object({ userId: databaseId });
const whoIgnoresRequest = z.object({
  userId: databaseId,
  among: z.array(databaseId).max(MAX_FRIENDS),
});
const listFriendsRequest = z.object({
  ownerId: databaseId,
  viewerId: databaseId,
  page: z.number().int().min(1).max(1_000),
  groupId: databaseId.optional(),
});
const createGroupRequest = z.object({
  ownerId: databaseId,
  name: groupName,
});
const renameGroupRequest = z.object({ ownerId: databaseId, groupId: databaseId, name: groupName });
const deleteGroupRequest = z.object({ ownerId: databaseId, groupId: databaseId });
const setFriendGroupsRequest = z.object({ ownerId: databaseId, friendId: databaseId, groupIds });
const inviteRequest = z.object({
  userId: databaseId,
  email: z.string().max(MAX_EMAIL_LENGTH).pipe(z.email()),
  language: z.enum(languages),
});

/** Receives the gRPC calls, refuses the malformed ones and hands the rest over. */
@Controller()
export class FriendsController implements Calls<FriendsServer> {
  constructor(
    private readonly requests: RequestsService,
    private readonly friendships: FriendshipsService,
    private readonly relations: RelationService,
    private readonly groups: GroupsService,
    private readonly ignores: IgnoresService,
    private readonly invitations: InvitationsService,
  ) {}

  @GrpcMethod('Friends', 'requestFriendship')
  async requestFriendship(request: RequestFriendshipRequest): Promise<RequestFriendshipResponse> {
    const { fromUserId, toUserId, message } = check(requestFriendshipRequest, request);
    return { outcome: await this.requests.request(fromUserId, toUserId, message) };
  }

  @GrpcMethod('Friends', 'answerRequest')
  async answerRequest(request: AnswerRequestRequest): Promise<AnswerRequestResponse> {
    const answer = check(answerRequestRequest, request);
    const { userId, fromUserId, accept } = answer;
    return { outcome: await this.requests.answer(userId, fromUserId, accept, answer.groupIds) };
  }

  @GrpcMethod('Friends', 'listRequests')
  async listRequests(request: ListRequestsRequest): Promise<ListRequestsResponse> {
    return { requests: await this.requests.received(check(databaseId, request.userId)) };
  }

  @GrpcMethod('Friends', 'removeFriend')
  async removeFriend(request: RemoveFriendRequest): Promise<RemoveFriendResponse> {
    const { userId, friendId } = check(removeFriendRequest, request);
    await this.friendships.remove(userId, friendId);
    return {};
  }

  @GrpcMethod('Friends', 'getRelation')
  async getRelation(request: GetRelationRequest): Promise<GetRelationResponse> {
    const { viewerId, ownerId } = check(
      z.object({ viewerId: databaseId, ownerId: databaseId }),
      request,
    );
    return this.relations.between(viewerId, ownerId);
  }

  @GrpcMethod('Friends', 'friendsAmong')
  async friendsAmong(request: FriendsAmongRequest): Promise<FriendsAmongResponse> {
    const { ownerId, userIds, groupIds } = check(friendsAmongRequest, request);
    return { friendIds: await this.friendships.among(ownerId, userIds, groupIds) };
  }

  @GrpcMethod('Friends', 'relationsAmong')
  async relationsAmong(request: RelationsAmongRequest): Promise<RelationsAmongResponse> {
    const { viewerId, userIds } = check(relationsAmongRequest, request);
    return this.relations.among(viewerId, userIds);
  }

  @GrpcMethod('Friends', 'allFriends')
  async allFriends(request: AllFriendsRequest): Promise<AllFriendsResponse> {
    const { userId } = check(allFriendsRequest, request);
    return { userIds: await this.friendships.all(userId) };
  }

  @GrpcMethod('Friends', 'listFriends')
  async listFriends(request: ListFriendsRequest): Promise<ListFriendsResponse> {
    const { ownerId, viewerId, page, groupId } = check(listFriendsRequest, request);
    if (groupId && viewerId !== ownerId) refuse('groups are seen only by their owner');
    return this.friendships.list(ownerId, viewerId, page, groupId);
  }

  @GrpcMethod('Friends', 'friendsBox')
  async friendsBox(request: FriendsBoxRequest): Promise<FriendsBoxResponse> {
    return this.friendships.box(check(databaseId, request.ownerId));
  }

  @GrpcMethod('Friends', 'listGroups')
  async listGroups(request: ListGroupsRequest): Promise<ListGroupsResponse> {
    const { ownerId, friendId } = check(
      z.object({ ownerId: databaseId, friendId: databaseId.optional() }),
      request,
    );
    return { groups: await this.groups.list(ownerId, friendId) };
  }

  @GrpcMethod('Friends', 'createGroup')
  async createGroup(request: CreateGroupRequest): Promise<CreateGroupResponse> {
    const { ownerId, name } = check(createGroupRequest, request);
    const result = await this.groups.create(ownerId, name);
    return {
      outcome:
        typeof result === 'object'
          ? { $case: 'group', value: result }
          : { $case: 'denial', value: result },
    };
  }

  @GrpcMethod('Friends', 'renameGroup')
  async renameGroup(request: RenameGroupRequest): Promise<RenameGroupResponse> {
    const { ownerId, groupId, name } = check(renameGroupRequest, request);
    return { denial: await this.groups.rename(ownerId, groupId, name) };
  }

  @GrpcMethod('Friends', 'deleteGroup')
  async deleteGroup(request: DeleteGroupRequest): Promise<DeleteGroupResponse> {
    const { ownerId, groupId } = check(deleteGroupRequest, request);
    await this.groups.delete(ownerId, groupId);
    return {};
  }

  @GrpcMethod('Friends', 'setFriendGroups')
  async setFriendGroups(request: SetFriendGroupsRequest): Promise<SetFriendGroupsResponse> {
    const { ownerId, friendId, groupIds } = check(setFriendGroupsRequest, request);
    return { set: await this.groups.setFor(ownerId, friendId, groupIds) };
  }

  @GrpcMethod('Friends', 'ignore')
  async ignore(request: IgnoreRequest): Promise<IgnoreResponse> {
    const { userId, ignoredId } = check(ignoreRequest, request);
    await this.ignores.ignore(userId, ignoredId);
    return {};
  }

  @GrpcMethod('Friends', 'stopIgnoring')
  async stopIgnoring(request: StopIgnoringRequest): Promise<StopIgnoringResponse> {
    const { userId, ignoredId } = check(ignoreRequest, request);
    await this.ignores.stop(userId, ignoredId);
    return {};
  }

  @GrpcMethod('Friends', 'listIgnored')
  async listIgnored(request: ListIgnoredRequest): Promise<ListIgnoredResponse> {
    return { userIds: await this.ignores.list(check(databaseId, request.userId)) };
  }

  @GrpcMethod('Friends', 'closeFriends')
  async closeFriends(request: CloseFriendsRequest): Promise<CloseFriendsResponse> {
    const { userId, among } = check(whoIgnoresRequest, request);
    return { userIds: await this.friendships.closeFriends(userId, among) };
  }

  @GrpcMethod('Friends', 'chatCandidates')
  async chatCandidates(request: ChatCandidatesRequest): Promise<ChatCandidatesResponse> {
    return { candidates: await this.friendships.chatCandidates(check(databaseId, request.userId)) };
  }

  @GrpcMethod('Friends', 'whoIgnores')
  async whoIgnores(request: WhoIgnoresRequest): Promise<WhoIgnoresResponse> {
    const { userId, among } = check(whoIgnoresRequest, request);
    return { userIds: await this.ignores.whoIgnores(userId, among) };
  }

  @GrpcMethod('Friends', 'invite')
  async invite(request: InviteRequest): Promise<InviteResponse> {
    const { userId, email, language } = check(inviteRequest, request);
    return { sent: await this.invitations.invite(userId, email.toLowerCase(), language) };
  }
}
