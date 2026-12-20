import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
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
  type GetConversationRequest,
  type GetConversationResponse,
  type ListScrapsRequest,
  type ListScrapsResponse,
  type PreviewScrapRequest,
  type PreviewScrapResponse,
  type ScrapsServer,
  SendDenial,
  type SendScrapRequest,
  type SendScrapResponse,
} from '@orkult/contracts/scraps';
import { hasHtml, render } from '@orkult/formatting';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { PeopleClient } from './people/people.client.js';
import { ScrapbookService } from './reading/scrapbook.service.js';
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
    return this.scrapbook.list(viewerId, ownerId, pageSize, page);
  }

  @GrpcMethod('Scraps', 'getConversation')
  async getConversation(request: GetConversationRequest): Promise<GetConversationResponse> {
    const { viewerId, rootId } = check(getConversationRequest, request);
    return { scraps: await this.scrapbook.conversation(viewerId, rootId) };
  }

  @GrpcMethod('Scraps', 'deleteScraps')
  async deleteScraps(request: DeleteScrapsRequest): Promise<DeleteScrapsResponse> {
    const { userId, ownerId, scrapIds } = check(deleteScrapsRequest, request);
    const deleted = await this.deleting.delete(userId, ownerId, scrapIds);
    return { deleted, total: await this.scrapbook.count(ownerId, userId) };
  }

  @GrpcMethod('Scraps', 'countScraps')
  async countScraps(request: CountScrapsRequest): Promise<CountScrapsResponse> {
    const { ownerId, viewerId } = check(countScrapsRequest, request);
    return { total: await this.scrapbook.count(ownerId, viewerId) };
  }
}
