import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import { Reach } from '@orkult/contracts/friends';
import {
  MAX_SCRAP_LENGTH,
  MAX_SCRAPS_DELETED,
  SCRAP_PAGE_SIZES,
} from '@orkult/contracts/scrap-rules';
import {
  type CountScrapsRequest,
  type CountScrapsResponse,
  type DeleteScrapsRequest,
  type DeleteScrapsResponse,
  type DeleteSpamRequest,
  type DeleteSpamResponse,
  type GetConversationRequest,
  type GetConversationResponse,
  type GetPrivacyRequest,
  type GetPrivacyResponse,
  type ListScrapsRequest,
  type ListScrapsResponse,
  type ListSpamRequest,
  type ListSpamResponse,
  type PreviewScrapRequest,
  type PreviewScrapResponse,
  type ReportSpamRequest,
  type ReportSpamResponse,
  type ScrapsServer,
  SendDenial,
  type SendScrapRequest,
  type SendScrapResponse,
  type SetPrivacyRequest,
  type SetPrivacyResponse,
} from '@orkult/contracts/scraps';
import { hasHtml, render } from '@orkult/formatting';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { PeopleClient } from './clients/people.client.js';
import { PrivacyService } from './privacy/privacy.service.js';
import { ScrapbookService } from './reading/scrapbook.service.js';
import { SpamService } from './spam/spam.service.js';
import { DeleteService } from './writing/delete.service.js';
import { SendService } from './writing/send.service.js';

const scrapId = z.uuid({ version: 'v7' });
/** Line breaks count as one character, whatever the browser sent. */
const text = z.string().transform((typed) => typed.replace(/\r\n/g, '\n').trim());

const sendScrapRequest = z.object({
  authorId: databaseId,
  ownerId: databaseId,
  text,
  sendKey: z.uuid(),
  replyTo: scrapId.optional(),
  photoId: z.uuid().optional(),
});
const previewScrapRequest = z.object({ authorId: databaseId, ownerId: databaseId, text });
const listScrapsRequest = z.object({
  viewerId: databaseId,
  ownerId: databaseId,
  pageSize: z.number().refine((size) => (SCRAP_PAGE_SIZES as readonly number[]).includes(size)),
  page: z.discriminatedUnion('$case', [
    z.object({ $case: z.literal('newest'), value: z.boolean() }),
    z.object({ $case: z.literal('oldest'), value: z.boolean() }),
    z.object({ $case: z.literal('olderThan'), value: scrapId }),
    z.object({ $case: z.literal('newerThan'), value: scrapId }),
  ]),
});
const getConversationRequest = z.object({ viewerId: databaseId, rootId: scrapId });
const deleteScrapsRequest = z.object({
  userId: databaseId,
  ownerId: databaseId,
  scrapIds: z.array(scrapId).min(1).max(MAX_SCRAPS_DELETED),
});
const countScrapsRequest = z.object({ ownerId: databaseId, viewerId: databaseId });
const scrapsOfOwner = z.object({
  ownerId: databaseId,
  scrapIds: z.array(scrapId).min(1).max(MAX_SCRAPS_DELETED),
});
const listSpamRequest = z.object({ ownerId: databaseId });
const getPrivacyRequest = z.object({ userId: databaseId });
const reach = z.literal([
  Reach.REACH_FRIENDS,
  Reach.REACH_FRIENDS_OF_FRIENDS,
  Reach.REACH_EVERYONE,
]);
const setPrivacyRequest = z.object({
  userId: databaseId,
  privacy: z.object({ writers: reach, readers: reach, testimonialReaders: reach }),
});

/** How the text of a scrap may be refused before anything else is looked at. */
function lengthDenial(typed: string, withPhoto = false): SendDenial | undefined {
  if (typed.length === 0 && !withPhoto) return SendDenial.SEND_DENIAL_EMPTY;
  if (typed.length > MAX_SCRAP_LENGTH) return SendDenial.SEND_DENIAL_TOO_LONG;
  return undefined;
}

@Controller()
export class ScrapsController implements Calls<ScrapsServer> {
  constructor(
    private readonly sending: SendService,
    private readonly deleting: DeleteService,
    private readonly scrapbook: ScrapbookService,
    private readonly people: PeopleClient,
    private readonly spam: SpamService,
    private readonly privacy: PrivacyService,
  ) {}

  @GrpcMethod('Scraps', 'sendScrap')
  async sendScrap(request: SendScrapRequest): Promise<SendScrapResponse> {
    const send = check(sendScrapRequest, request);
    const denial = lengthDenial(send.text, send.photoId !== undefined);
    if (denial) return { outcome: { $case: 'denial', value: denial } };
    return this.sending.send(send);
  }

  @GrpcMethod('Scraps', 'previewScrap')
  async previewScrap(request: PreviewScrapRequest): Promise<PreviewScrapResponse> {
    const { authorId, ownerId, text: typed } = check(previewScrapRequest, request);
    const denial = lengthDenial(typed);
    if (denial) return { outcome: { $case: 'denial', value: denial } };
    const { close } = await this.people.between(authorId, ownerId);
    if (hasHtml(typed) && !close) {
      return { outcome: { $case: 'denial', value: SendDenial.SEND_DENIAL_RICH_ONLY_FOR_FRIENDS } };
    }
    return { outcome: { $case: 'html', value: render(typed, close) } };
  }

  @GrpcMethod('Scraps', 'listScraps')
  async listScraps(request: ListScrapsRequest): Promise<ListScrapsResponse> {
    const { viewerId, ownerId, pageSize, page } = check(listScrapsRequest, request);
    const [mayRead, mayWrite] = await Promise.all([
      this.privacy.allows(viewerId, ownerId, 'readers'),
      this.privacy.allows(viewerId, ownerId, 'writers'),
    ]);
    if (!mayRead) {
      const total = await this.scrapbook.count(ownerId, viewerId);
      return { scraps: [], total, hasNewer: false, hasOlder: false, closed: true, mayWrite };
    }
    return { ...(await this.scrapbook.list(viewerId, ownerId, pageSize, page)), mayWrite };
  }

  @GrpcMethod('Scraps', 'getConversation')
  async getConversation(request: GetConversationRequest): Promise<GetConversationResponse> {
    const { viewerId, rootId } = check(getConversationRequest, request);
    const scraps = await this.scrapbook.conversation(viewerId, rootId);
    // A conversation runs over two scrapbooks: each half shows only where the viewer may read.
    const owners = [...new Set(scraps.map(({ ownerId }) => ownerId))];
    const readable = new Set<string>();
    for (const ownerId of owners)
      if (await this.privacy.allows(viewerId, ownerId, 'readers')) readable.add(ownerId);
    return { scraps: scraps.filter(({ ownerId }) => readable.has(ownerId)) };
  }

  @GrpcMethod('Scraps', 'deleteScraps')
  async deleteScraps(request: DeleteScrapsRequest): Promise<DeleteScrapsResponse> {
    const { userId, ownerId, scrapIds } = check(deleteScrapsRequest, request);
    const deleted = await this.deleting.delete(userId, ownerId, scrapIds);
    return { deleted, total: await this.scrapbook.count(ownerId, userId) };
  }

  @GrpcMethod('Scraps', 'reportSpam')
  async reportSpam(request: ReportSpamRequest): Promise<ReportSpamResponse> {
    const { ownerId, scrapIds } = check(scrapsOfOwner, request);
    const reported = await this.spam.report(ownerId, scrapIds);
    return { reported, total: await this.scrapbook.count(ownerId, ownerId) };
  }

  @GrpcMethod('Scraps', 'listSpam')
  async listSpam(request: ListSpamRequest): Promise<ListSpamResponse> {
    const { ownerId } = check(listSpamRequest, request);
    return { scraps: await this.spam.list(ownerId) };
  }

  @GrpcMethod('Scraps', 'deleteSpam')
  async deleteSpam(request: DeleteSpamRequest): Promise<DeleteSpamResponse> {
    const { ownerId, scrapIds } = check(scrapsOfOwner, request);
    await this.spam.delete(ownerId, scrapIds);
    return {};
  }

  @GrpcMethod('Scraps', 'getPrivacy')
  async getPrivacy(request: GetPrivacyRequest): Promise<GetPrivacyResponse> {
    const { userId } = check(getPrivacyRequest, request);
    return { privacy: await this.privacy.of(userId) };
  }

  @GrpcMethod('Scraps', 'setPrivacy')
  async setPrivacy(request: SetPrivacyRequest): Promise<SetPrivacyResponse> {
    const { userId, privacy } = check(setPrivacyRequest, request);
    await this.privacy.set(userId, privacy);
    return {};
  }

  @GrpcMethod('Scraps', 'countScraps')
  async countScraps(request: CountScrapsRequest): Promise<CountScrapsResponse> {
    const { ownerId, viewerId } = check(countScrapsRequest, request);
    return { total: await this.scrapbook.count(ownerId, viewerId) };
  }
}
