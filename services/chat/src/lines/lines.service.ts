import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  type Line,
  LineDenial,
  type LinesAfterResponse,
  type ListLinesResponse,
  type SendLineResponse,
} from '@orkult/contracts/chat';
import { CHAT_LINES_SHOWN, MAX_CHAT_LINE } from '@orkult/contracts/chat-rules';
import { renderChat } from '@orkult/formatting/chat';
import { LiveNotices, refuse } from '@orkult/service-kit';
import { FriendsClient } from '../clients/friends.client.js';
import { conversationOf } from '../ids.js';
import { LineStore, type StoredLine } from './line-store.js';
import { MinuteLimit } from './minute-limit.js';

/** A page that missed many lines gets them this many at a time. */
const LINES_AFTER = 200;

export type LineToSend = { senderId: string; toId: string; clientId: string; text: string };

/** The conversations: sending a line, reading them, and what each side has seen. */
@Injectable()
export class LinesService {
  constructor(
    private readonly store: LineStore,
    private readonly friends: FriendsClient,
    private readonly limit: MinuteLimit,
    private readonly live: LiveNotices,
  ) {}

  async send({ senderId, toId, clientId, text }: LineToSend): Promise<SendLineResponse> {
    if (senderId === toId) refuse('Nobody chats with themselves');
    if (!text) return denied(LineDenial.LINE_DENIAL_EMPTY);
    if (text.length > MAX_CHAT_LINE) return denied(LineDenial.LINE_DENIAL_TOO_LONG);
    const mayTalk =
      (await this.friends.partners(senderId, [toId])).has(toId) &&
      !(await this.store.isErased(senderId, toId));
    if (!mayTalk) return denied(LineDenial.LINE_DENIAL_NOT_FRIENDS);
    const wait = await this.limit.countOrWait(senderId, toId, clientId);
    if (wait > 0) return { outcome: { $case: 'waitSeconds', value: wait } };

    const conversationId = conversationOf(senderId, toId);
    const earlier = await this.store.reserve(conversationId, clientId, senderId, text);
    let line: StoredLine;
    if (earlier) {
      if (earlier.authorId !== senderId || earlier.text !== text) {
        refuse('This id was given to another line');
      }
      if (earlier.number === undefined) {
        // The first try is still numbering it: the page tries again in a moment.
        throw new RpcException({ code: status.UNAVAILABLE, message: 'The line is on its way' });
      }
      line = {
        number: earlier.number,
        authorId: senderId,
        text,
        sentAt: earlier.sentAt ?? new Date(),
      };
    } else {
      const sentAt = new Date();
      const number = await this.store.nextNumber(conversationId, sentAt);
      line = await this.store.keepNumber(conversationId, clientId, {
        number,
        authorId: senderId,
        text,
        sentAt,
      });
    }
    // Again on every try: each step leaves the same thing however many times it runs. The
    // talk goes first, so whoever leaves Orkult meanwhile finds this conversation to erase.
    await this.store.addTalk(senderId, toId);
    await this.store.write(conversationId, line);
    if (await this.store.isErased(senderId, toId)) {
      // One of the two left while the line was on its way: the conversation goes again, with
      // whatever this line brought back of it.
      await this.store.erase(senderId, toId, line.number);
      return denied(LineDenial.LINE_DENIAL_NOT_FRIENDS);
    }
    await this.store.markRead(conversationId, senderId, line.number);
    await Promise.all([
      this.live.tell(toId, { changed: 'chat', with: senderId }),
      // The sender's other pages show it too.
      this.live.tell(senderId, { changed: 'chat', with: toId }),
    ]);
    return { outcome: { $case: 'sent', value: shown(line) } };
  }

  /** The newest lines, or those before a number, oldest first. */
  async list(userId: string, withId: string, before?: bigint): Promise<ListLinesResponse> {
    const conversationId = conversationOf(userId, withId);
    const last = await this.store.lastNumber(conversationId);
    if (last === undefined) return { lines: [], hasOlder: false };
    const from = before === undefined || before > last + 1n ? last + 1n : before;
    const lines = await this.store.before(conversationId, from, CHAT_LINES_SHOWN + 1);
    const hasOlder = lines.length > CHAT_LINES_SHOWN;
    return { lines: lines.slice(0, CHAT_LINES_SHOWN).reverse().map(shown), hasOlder };
  }

  async after(userId: string, withId: string, after: bigint): Promise<LinesAfterResponse> {
    const conversationId = conversationOf(userId, withId);
    const last = await this.store.lastNumber(conversationId);
    if (last === undefined || last <= after) return { lines: [], hasNewer: false };
    const lines = await this.store.after(conversationId, after, last, LINES_AFTER + 1);
    return {
      lines: lines.slice(0, LINES_AFTER).map(shown),
      hasNewer: lines.length > LINES_AFTER,
    };
  }

  /** The person's other pages stop showing the conversation as new. */
  async markRead(userId: string, withId: string, upTo: bigint): Promise<void> {
    const conversationId = conversationOf(userId, withId);
    const last = (await this.store.lastNumber(conversationId)) ?? 0n;
    const until = upTo > last ? last : upTo;
    if (until > 0n && (await this.store.markRead(conversationId, userId, until))) {
      await this.live.tell(userId, { changed: 'chat', with: withId });
    }
  }

  /** Whoever wrote something the person has not seen, the newest conversation first. */
  async unread(userId: string): Promise<string[]> {
    const others = await this.store.talksOf(userId);
    const conversationOfEach = new Map(others.map((id) => [conversationOf(userId, id), id]));
    const ids = [...conversationOfEach.keys()];
    const [lasts, reads] = await Promise.all([
      this.store.lastOf(ids),
      this.store.readsOf(ids, userId),
    ]);
    return ids
      .filter((id) => (lasts.get(id)?.number ?? 0n) > (reads.get(id) ?? 0n))
      .sort((a, b) => (lasts.get(b)?.at.getTime() ?? 0) - (lasts.get(a)?.at.getTime() ?? 0))
      .map((id) => conversationOfEach.get(id) ?? '');
  }
}

function denied(denial: LineDenial): SendLineResponse {
  return { outcome: { $case: 'denial', value: denial } };
}

function shown(line: StoredLine): Line {
  return {
    number: Number(line.number),
    authorId: line.authorId,
    html: renderChat(line.text),
    sentAt: line.sentAt.getTime(),
  };
}
