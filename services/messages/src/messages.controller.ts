import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import { MAX_MESSAGES_CHANGED, MESSAGES_PER_PAGE } from '@orkult/contracts/message-rules';
import {
  type CountUnreadRequest,
  type CountUnreadResponse,
  type DeleteMessagesRequest,
  type DeleteMessagesResponse,
  type ListMessagesRequest,
  type ListMessagesResponse,
  type MarkReadRequest,
  type MarkReadResponse,
  type MessagesServer,
  type OpenMessageRequest,
  type OpenMessageResponse,
  type ReportSpamRequest,
  type ReportSpamResponse,
  type SendMessageRequest,
  type SendMessageResponse,
} from '@orkult/contracts/messages';
import { check, databaseId, refuse } from '@orkult/service-kit';
import { z } from 'zod';
import { FoldersService, folderName } from './reading/folders.service.js';
import { SpamService } from './spam/spam.service.js';
import { SendService } from './writing/send.service.js';

const messageId = z.uuid({ version: 'v7' });
/** Line breaks count as one character, whatever the browser sent. */
const text = z.string().transform((typed) => typed.replace(/\r\n/g, '\n').trim());

const sendMessageRequest = z.object({
  senderId: databaseId,
  sendKey: z.uuid(),
  to: z.discriminatedUnion('$case', [
    z.object({ $case: z.literal('personId'), value: databaseId }),
    z.object({ $case: z.literal('groupId'), value: databaseId }),
    z.object({ $case: z.literal('communityId'), value: databaseId }),
  ]),
  subject: z
    .string()
    // One line: no line breaks or other control characters, nor marks that turn text around.
    .transform((typed) => typed.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim()),
  body: text,
});
const listMessagesRequest = z.object({
  ownerId: databaseId,
  folder: z.number(),
  pageSize: z.number().int().min(1).max(MESSAGES_PER_PAGE),
  page: z.discriminatedUnion('$case', [
    z.object({ $case: z.literal('newest'), value: z.boolean() }),
    z.object({ $case: z.literal('oldest'), value: z.boolean() }),
    z.object({ $case: z.literal('olderThan'), value: messageId }),
    z.object({ $case: z.literal('newerThan'), value: messageId }),
  ]),
});
const openMessageRequest = z.object({ ownerId: databaseId, messageId, keepUnread: z.boolean() });
const messageIds = z.array(messageId).min(1).max(MAX_MESSAGES_CHANGED);
/** "marcar como lida" and "denunciar spam". */
const inboxRequest = z.object({ ownerId: databaseId, messageIds });
const deleteMessagesRequest = z.object({ ownerId: databaseId, folder: z.number(), messageIds });

@Controller()
export class MessagesController implements Calls<MessagesServer> {
  constructor(
    private readonly sending: SendService,
    private readonly folders: FoldersService,
    private readonly spam: SpamService,
  ) {}

  @GrpcMethod('Messages', 'sendMessage')
  async sendMessage(request: SendMessageRequest): Promise<SendMessageResponse> {
    return this.sending.send(check(sendMessageRequest, request));
  }

  @GrpcMethod('Messages', 'listMessages')
  async listMessages(request: ListMessagesRequest): Promise<ListMessagesResponse> {
    const { ownerId, folder, pageSize, page } = check(listMessagesRequest, request);
    const name = folderName(folder);
    if (!name) return refuse('There is no such folder');
    return this.folders.list(ownerId, name, pageSize, page);
  }

  @GrpcMethod('Messages', 'openMessage')
  async openMessage(request: OpenMessageRequest): Promise<OpenMessageResponse> {
    const { ownerId, messageId: id, keepUnread } = check(openMessageRequest, request);
    const message = await this.folders.open(ownerId, id, { keepUnread });
    return message ? { message } : {};
  }

  @GrpcMethod('Messages', 'markRead')
  async markRead(request: MarkReadRequest): Promise<MarkReadResponse> {
    const { ownerId, messageIds } = check(inboxRequest, request);
    await this.folders.markRead(ownerId, messageIds);
    return {};
  }

  @GrpcMethod('Messages', 'deleteMessages')
  async deleteMessages(request: DeleteMessagesRequest): Promise<DeleteMessagesResponse> {
    const { ownerId, folder, messageIds } = check(deleteMessagesRequest, request);
    const name = folderName(folder);
    if (!name) return refuse('There is no such folder');
    return { deleted: await this.folders.delete(ownerId, name, messageIds) };
  }

  @GrpcMethod('Messages', 'reportSpam')
  async reportSpam(request: ReportSpamRequest): Promise<ReportSpamResponse> {
    const { ownerId, messageIds } = check(inboxRequest, request);
    return { reported: await this.spam.report(ownerId, messageIds) };
  }

  @GrpcMethod('Messages', 'countUnread')
  async countUnread(request: CountUnreadRequest): Promise<CountUnreadResponse> {
    return { unread: await this.folders.countUnread(check(databaseId, request.ownerId)) };
  }
}
