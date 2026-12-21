import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import {
  Audience,
  type ChangeChatListRequest,
  type ChangeChatListResponse,
  type ChatServer,
  Choice,
  type ChoosePresenceRequest,
  type ChoosePresenceResponse,
  type GetChatSettingsRequest,
  type GetChatSettingsResponse,
  type KeepOnlineRequest,
  type KeepOnlineResponse,
  type LinesAfterRequest,
  type LinesAfterResponse,
  type ListChatFriendsRequest,
  type ListChatFriendsResponse,
  type ListLinesRequest,
  type ListLinesResponse,
  type ListOnlineRequest,
  type ListOnlineResponse,
  type ListUnreadRequest,
  type ListUnreadResponse,
  type MarkReadRequest,
  type MarkReadResponse,
  type PresenceAmongRequest,
  type PresenceAmongResponse,
  type ReportConversationRequest,
  type ReportConversationResponse,
  type SaveChatSettingsRequest,
  type SaveChatSettingsResponse,
  type SendLineRequest,
  type SendLineResponse,
} from '@orkult/contracts/chat';
import { MAX_CHAT_LINE } from '@orkult/contracts/chat-rules';
import { MAX_REPORT_DETAILS_LENGTH, REASONS_OF } from '@orkult/contracts/moderation-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { check, databaseId, refuse } from '@orkult/service-kit';
import { z } from 'zod';
import { LinesService } from './lines/lines.service.js';
import { ChatListService } from './list/chat-list.service.js';
import { type AudienceName, ChatSettings, type ChoiceName } from './list/chat-settings.js';
import { ReportConversation } from './moderation/report-conversation.js';
import { CHOICE_OF, PresenceService } from './presence/presence.service.js';

/** A line number, which JavaScript keeps exactly up to 2^53. */
const lineNumber = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
/** Most people a page asks about at once: a profile and its friends. */
const MOST_ASKED = 200;

const keepOnlineRequest = z.object({
  userId: databaseId,
  idleSeconds: z.number().int().min(0),
});
const choosePresenceRequest = z.object({ userId: databaseId, choice: z.number() });
const presenceAmongRequest = z.object({
  viewerId: databaseId,
  userIds: z.array(databaseId).max(MOST_ASKED),
});
const sendLineRequest = z.object({
  senderId: databaseId,
  toId: databaseId,
  clientId: z.uuid(),
  // A little too long is told to the person; far too long is not a page of ours.
  text: z
    .string()
    .max(MAX_CHAT_LINE * 4)
    .transform((typed) => typed.replace(/\r\n/g, '\n').trim()),
});
const conversationRequest = z.object({ userId: databaseId, withId: databaseId });
const listLinesRequest = conversationRequest.extend({ before: lineNumber.optional() });
const linesAfterRequest = conversationRequest.extend({ after: lineNumber });
const reportConversationRequest = z.object({
  reporterId: databaseId,
  withId: databaseId,
  reason: z
    .enum(Reason)
    .refine((reason) => REASONS_OF[ContentKind.CONTENT_KIND_CONVERSATION].includes(reason)),
  details: z.string().trim().max(MAX_REPORT_DETAILS_LENGTH),
});
const markReadRequest = conversationRequest.extend({ upTo: lineNumber });
const changeChatListRequest = z.object({
  userId: databaseId,
  friendId: databaseId,
  onList: z.boolean(),
});
const saveChatSettingsRequest = z.object({ userId: databaseId, audience: z.number() });

const CHOICE_NAMES = new Map<number, ChoiceName>(
  (Object.entries(CHOICE_OF) as [ChoiceName, Choice][]).map(([name, choice]) => [choice, name]),
);
const AUDIENCE_NAMES = new Map<number, AudienceName>([
  [Audience.AUDIENCE_CHAT_LIST, 'chat_list'],
  [Audience.AUDIENCE_ALL_FRIENDS, 'all_friends'],
]);
const AUDIENCE_OF: Record<AudienceName, Audience> = {
  chat_list: Audience.AUDIENCE_CHAT_LIST,
  all_friends: Audience.AUDIENCE_ALL_FRIENDS,
};

@Controller()
export class ChatController implements Calls<ChatServer> {
  constructor(
    private readonly presence: PresenceService,
    private readonly lines: LinesService,
    private readonly list: ChatListService,
    private readonly settings: ChatSettings,
    private readonly reports: ReportConversation,
  ) {}

  @GrpcMethod('Chat', 'keepOnline')
  async keepOnline(request: KeepOnlineRequest): Promise<KeepOnlineResponse> {
    const { userId, idleSeconds } = check(keepOnlineRequest, request);
    return this.presence.keepOnline(userId, idleSeconds);
  }

  @GrpcMethod('Chat', 'choosePresence')
  async choosePresence(request: ChoosePresenceRequest): Promise<ChoosePresenceResponse> {
    const { userId, choice } = check(choosePresenceRequest, request);
    const name = CHOICE_NAMES.get(choice);
    if (!name) return refuse('There is no such choice');
    await this.presence.choose(userId, name);
    return {};
  }

  @GrpcMethod('Chat', 'listOnline')
  async listOnline(request: ListOnlineRequest): Promise<ListOnlineResponse> {
    const userId = check(databaseId, request.userId);
    const [{ choice }, friends] = await Promise.all([
      this.settings.of(userId),
      this.presence.online(userId),
    ]);
    return { choice: CHOICE_OF[choice], friends };
  }

  @GrpcMethod('Chat', 'presenceAmong')
  async presenceAmong(request: PresenceAmongRequest): Promise<PresenceAmongResponse> {
    const { viewerId, userIds } = check(presenceAmongRequest, request);
    return { online: await this.presence.visibleAmong(viewerId, userIds) };
  }

  @GrpcMethod('Chat', 'sendLine')
  async sendLine(request: SendLineRequest): Promise<SendLineResponse> {
    return this.lines.send(check(sendLineRequest, request));
  }

  @GrpcMethod('Chat', 'listLines')
  async listLines(request: ListLinesRequest): Promise<ListLinesResponse> {
    const { userId, withId, before } = check(listLinesRequest, request);
    return this.lines.list(userId, withId, before === undefined ? undefined : BigInt(before));
  }

  @GrpcMethod('Chat', 'reportConversation')
  async reportConversation(
    request: ReportConversationRequest,
  ): Promise<ReportConversationResponse> {
    const { reporterId, withId, reason, details } = check(reportConversationRequest, request);
    return { reported: await this.reports.report(reporterId, withId, reason, details) };
  }

  @GrpcMethod('Chat', 'linesAfter')
  async linesAfter(request: LinesAfterRequest): Promise<LinesAfterResponse> {
    const { userId, withId, after } = check(linesAfterRequest, request);
    return this.lines.after(userId, withId, BigInt(after));
  }

  @GrpcMethod('Chat', 'markRead')
  async markRead(request: MarkReadRequest): Promise<MarkReadResponse> {
    const { userId, withId, upTo } = check(markReadRequest, request);
    await this.lines.markRead(userId, withId, BigInt(upTo));
    return {};
  }

  @GrpcMethod('Chat', 'listUnread')
  async listUnread(request: ListUnreadRequest): Promise<ListUnreadResponse> {
    return { withIds: await this.lines.unread(check(databaseId, request.userId)) };
  }

  @GrpcMethod('Chat', 'listChatFriends')
  async listChatFriends(request: ListChatFriendsRequest): Promise<ListChatFriendsResponse> {
    return this.list.friendsOf(check(databaseId, request.userId));
  }

  @GrpcMethod('Chat', 'changeChatList')
  async changeChatList(request: ChangeChatListRequest): Promise<ChangeChatListResponse> {
    const { userId, friendId, onList } = check(changeChatListRequest, request);
    if (!(await this.list.change(userId, friendId, onList))) {
      return refuse('Only a friend goes on the chat list');
    }
    // Whether the friend sees the person on line may have changed.
    await this.presence.tellAbout(userId, [friendId]);
    return {};
  }

  @GrpcMethod('Chat', 'getChatSettings')
  async getChatSettings(request: GetChatSettingsRequest): Promise<GetChatSettingsResponse> {
    const { audience } = await this.settings.of(check(databaseId, request.userId));
    return { audience: AUDIENCE_OF[audience] };
  }

  @GrpcMethod('Chat', 'saveChatSettings')
  async saveChatSettings(request: SaveChatSettingsRequest): Promise<SaveChatSettingsResponse> {
    const { userId, audience } = check(saveChatSettingsRequest, request);
    const name = AUDIENCE_NAMES.get(audience);
    if (!name) return refuse('There is no such audience');
    await this.settings.saveAudience(userId, name);
    // Who sees the person may have grown or shrunk: every friend on line looks again.
    await this.presence.tellAllFriends(userId);
    return {};
  }
}
