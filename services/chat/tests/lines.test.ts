import { randomUUID } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { Audience, type Line, LineDenial } from '@orkult/contracts/chat';
import {
  CHAT_LINES_PER_MINUTE,
  CHAT_LINES_SHOWN,
  MAX_CHAT_LINE,
} from '@orkult/contracts/chat-rules';
import { REPORTED_CHAT_LINES } from '@orkult/contracts/moderation-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { conversationOf } from '../src/ids.js';
import { LineStore } from '../src/lines/line-store.js';
import { type Chat, startChat } from './support/chat.js';

function fail(message: string): never {
  throw new Error(message);
}

/** The first event waits for Kafka to hand the topics to the service. */
const READ_WITHIN_MS = 30_000;

let chat: Chat;

beforeAll(async () => {
  chat = await startChat();
}, 240_000);

afterAll(async () => {
  await chat?.stop();
});

describe('a line between two friends', () => {
  test('both see it, numbered, with smileys and links and never HTML', async () => {
    const [bia, theo] = chat.friends(2);
    const line = await sent(bia, theo, 'oi :) <b>olha</b> https://example.com/a?b=1&c=2.');

    expect(line).toMatchObject({ number: 1, authorId: bia });
    expect(line.html).toContain('<img');
    expect(line.html).toContain('&lt;b&gt;olha&lt;/b&gt;');
    expect(line.html).toContain('href="https://example.com/a?b=1&amp;c=2"');
    for (const [userId, withId] of [
      [bia, theo],
      [theo, bia],
    ] as const) {
      const { lines, hasOlder } = await chat.listLines({ userId, withId });
      expect(lines).toEqual([line]);
      expect(hasOlder).toBe(false);
    }
  });

  test('the other side’s pages are told, and the sender’s other pages too', async () => {
    const [bia, theo] = chat.friends(2);
    await chat.liveNotices(theo);
    await chat.liveNotices(bia);
    await sent(bia, theo, 'tá aí?');

    expect(await chat.liveNotices(theo)).toEqual([{ changed: 'chat', with: bia }]);
    expect(await chat.liveNotices(bia)).toEqual([{ changed: 'chat', with: theo }]);
  });

  test('empty, too long, to oneself or to someone who is not a friend: refused', async () => {
    const [bia, theo] = chat.friends(2);
    const stranger = chat.newPerson();

    expect(await denial(bia, theo, '  \n ')).toBe(LineDenial.LINE_DENIAL_EMPTY);
    expect(await denial(bia, theo, 'a'.repeat(MAX_CHAT_LINE + 1))).toBe(
      LineDenial.LINE_DENIAL_TOO_LONG,
    );
    expect(await denial(bia, stranger, 'oi')).toBe(LineDenial.LINE_DENIAL_NOT_FRIENDS);
    await expect(send(bia, bia, 'oi')).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
    expect((await chat.listLines({ userId: bia, withId: stranger })).lines).toEqual([]);
  });

  test('someone either of them ignores cannot be written to', async () => {
    const [bia, theo, nina] = chat.friends(3);
    chat.ignore(theo, bia);
    chat.ignore(bia, nina);

    expect(await denial(bia, theo, 'oi')).toBe(LineDenial.LINE_DENIAL_NOT_FRIENDS);
    expect(await denial(theo, bia, 'oi')).toBe(LineDenial.LINE_DENIAL_NOT_FRIENDS);
    expect(await denial(nina, bia, 'oi')).toBe(LineDenial.LINE_DENIAL_NOT_FRIENDS);
  });

  test('without Amigos nothing is sent, and the page is told to try again', async () => {
    const [bia, theo] = chat.friends(2);
    chat.amigosDown(true);
    try {
      await expect(send(bia, theo, 'oi')).rejects.toMatchObject({ code: status.UNAVAILABLE });
    } finally {
      chat.amigosDown(false);
    }
    expect((await chat.listLines({ userId: bia, withId: theo })).lines).toEqual([]);
  });
});

describe('sending again and at once', () => {
  test('the same line tried again keeps its number and is written once', async () => {
    const [bia, theo] = chat.friends(2);
    const clientId = randomUUID();
    const tries = await Promise.allSettled(
      Array.from({ length: 5 }, () => send(bia, theo, 'uma vez só', clientId)),
    );
    const numbers = tries
      .filter((tried) => tried.status === 'fulfilled')
      .map(({ value }) => (value.outcome?.$case === 'sent' ? value.outcome.value.number : 0));
    // A try that arrives while the first is numbering it is told to come back.
    for (const tried of tries) {
      if (tried.status === 'rejected')
        expect(tried.reason).toMatchObject({ code: status.UNAVAILABLE });
    }
    await vi.waitFor(async () => {
      const again = await send(bia, theo, 'uma vez só', clientId);
      expect(again.outcome?.$case).toBe('sent');
    });
    expect(new Set([...numbers, 1])).toEqual(new Set([1]));
    expect((await chat.listLines({ userId: theo, withId: bia })).lines).toHaveLength(1);
  });

  test('an id given to another line is refused', async () => {
    const [bia, theo] = chat.friends(2);
    const clientId = randomUUID();
    await sent(bia, theo, 'primeira', clientId);
    await expect(send(bia, theo, 'outra', clientId)).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });

  test('both typing at once: every line gets its own number, none is lost', async () => {
    const [bia, theo] = chat.friends(2);
    const texts = Array.from({ length: 10 }, (_, at) => `linha ${at}`);
    await Promise.all(
      texts.flatMap((text) => [sent(bia, theo, `bia ${text}`), sent(theo, bia, `theo ${text}`)]),
    );
    const { lines } = await chat.listLines({ userId: bia, withId: theo });
    expect(lines.map(({ number }) => number)).toEqual(
      Array.from({ length: 20 }, (_, at) => at + 1),
    );
    expect(new Set(lines.map(({ html }) => html)).size).toBe(20);
  });

  test(`more than ${CHAT_LINES_PER_MINUTE} lines in a minute: the page is told to wait`, async () => {
    const bia = chat.newPerson();
    const others = Array.from({ length: 3 }, () => chat.newPerson());
    for (const other of others) chat.befriend(bia, other);
    for (let at = 0; at < CHAT_LINES_PER_MINUTE; at += 1) {
      await sent(bia, others[at % others.length] ?? '', `linha ${at}`);
    }
    const { outcome } = await send(bia, others[0] ?? '', 'mais uma');
    expect(outcome?.$case).toBe('waitSeconds');
    expect(outcome?.$case === 'waitSeconds' && outcome.value).toBeGreaterThan(0);
  });

  test('one page id sent to many friends counts once for each of them', async () => {
    const bia = chat.newPerson();
    const others = Array.from({ length: CHAT_LINES_PER_MINUTE + 1 }, () => chat.newPerson());
    for (const other of others) chat.befriend(bia, other);
    const clientId = randomUUID();
    for (const other of others.slice(0, CHAT_LINES_PER_MINUTE)) {
      await sent(bia, other, 'oi', clientId);
    }
    const { outcome } = await send(bia, others.at(-1) ?? '', 'oi', clientId);
    expect(outcome?.$case).toBe('waitSeconds');
  });
});

describe('reading a conversation', () => {
  test(`a window shows the last ${CHAT_LINES_SHOWN}; older ones come by going back`, async () => {
    const [bia, theo] = chat.friends(2);
    const total = CHAT_LINES_SHOWN + 5;
    for (let at = 1; at <= total; at += 1) {
      await chat.redis.del(`chat:lines-last-minute:${bia}`);
      await sent(bia, theo, `linha ${at}`);
    }

    const newest = await chat.listLines({ userId: theo, withId: bia });
    expect(newest.lines).toHaveLength(CHAT_LINES_SHOWN);
    expect(newest.lines[0]?.number).toBe(6);
    expect(newest.lines.at(-1)?.number).toBe(total);
    expect(newest.hasOlder).toBe(true);

    const older = await chat.listLines({ userId: theo, withId: bia, before: 6 });
    expect(older.lines.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5]);
    expect(older.hasOlder).toBe(false);
  });

  test('a page that was away gets what came after the last line it has', async () => {
    const [bia, theo] = chat.friends(2);
    await sent(bia, theo, 'um');
    await sent(theo, bia, 'dois');
    await sent(bia, theo, 'três');

    const { lines, hasNewer } = await chat.linesAfter({ userId: theo, withId: bia, after: 1 });
    expect(lines.map(({ number }) => number)).toEqual([2, 3]);
    expect(hasNewer).toBe(false);
    expect((await chat.linesAfter({ userId: theo, withId: bia, after: 3 })).lines).toEqual([]);
  });
});

describe('what is unread', () => {
  test('a line written while the friend was away waits for them, newest conversation first', async () => {
    const [theo, bia, nina] = chat.friends(3);
    await sent(bia, theo, 'oi theo');
    await sent(nina, theo, 'oi theo, é a nina');

    expect((await chat.listUnread({ userId: theo })).withIds).toEqual([nina, bia]);
    // The sender has seen their own lines.
    expect((await chat.listUnread({ userId: bia })).withIds).toEqual([]);

    await chat.markRead({ userId: theo, withId: bia, upTo: 1 });
    expect((await chat.listUnread({ userId: theo })).withIds).toEqual([nina]);
  });

  test('read only moves forward, and never past the last line', async () => {
    const [bia, theo] = chat.friends(2);
    await sent(bia, theo, 'um');
    await sent(bia, theo, 'dois');

    await chat.markRead({ userId: theo, withId: bia, upTo: 99 });
    await chat.markRead({ userId: theo, withId: bia, upTo: 1 });
    expect((await chat.listUnread({ userId: theo })).withIds).toEqual([]);
    await sent(bia, theo, 'três');
    expect((await chat.listUnread({ userId: theo })).withIds).toEqual([bia]);
  });

  test('reading tells the reader’s other pages, once', async () => {
    const [bia, theo] = chat.friends(2);
    await sent(bia, theo, 'oi');
    await chat.liveNotices(theo);

    await chat.markRead({ userId: theo, withId: bia, upTo: 1 });
    await chat.markRead({ userId: theo, withId: bia, upTo: 1 });
    expect(await chat.liveNotices(theo)).toEqual([{ changed: 'chat', with: bia }]);
  });
});

describe('denunciar', () => {
  test(`the report takes the last ${REPORTED_CHAT_LINES} lines, the oldest first`, async () => {
    const [bia, theo] = chat.friends(2);
    // Each one writes half: within the limit of a minute.
    for (let index = 1; index <= REPORTED_CHAT_LINES + 2; index += 1) {
      await sent(index % 2 ? theo : bia, index % 2 ? bia : theo, `linha ${index}`);
    }
    chat.reports();

    const { reported } = await chat.reportConversation({
      reporterId: bia,
      withId: theo,
      reason: Reason.REASON_HARASSMENT,
      details: 'não para',
    });

    expect(reported).toBe(true);
    const received: ReturnType<Chat['reports']> = [];
    await vi.waitFor(() => {
      received.push(...chat.reports());
      expect(received).toHaveLength(1);
    }, READ_WITHIN_MS);
    const [{ key, report } = fail('no report')] = received;
    const kind = ContentKind.CONTENT_KIND_CONVERSATION;
    const conversation = BigInt(bia) < BigInt(theo) ? `${bia}:${theo}` : `${theo}:${bia}`;
    expect(key).toBe(`${kind}:${conversation}/${theo}`);
    expect(report).toMatchObject({
      content: { kind, authorId: theo },
      reporterId: bia,
      reason: Reason.REASON_HARASSMENT,
      details: 'não para',
    });
    const lines = report.evidence?.lines ?? [];
    expect(lines.map(({ text }) => text)).toEqual(
      Array.from({ length: REPORTED_CHAT_LINES }, (_, index) => `linha ${index + 3}`),
    );
    expect(lines[0]).toMatchObject({ authorId: theo, saidAt: expect.any(Date) });
  });

  test('only when the other one wrote something, and only the reasons of a conversation', async () => {
    const [bia, theo, caio] = chat.friends(3);
    await sent(bia, theo, 'oi');
    const report = (withId: string, reason = Reason.REASON_OFFENSIVE) =>
      chat.reportConversation({ reporterId: bia, withId, reason, details: '' });

    expect((await report(theo)).reported).toBe(false);
    expect((await report(caio)).reported).toBe(false);
    await expect(report(theo, Reason.REASON_FAKE)).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });
});

describe('someone leaves Orkult', () => {
  test('their conversations go for both sides, and nothing is written to them again', async () => {
    const [ana, bia, theo] = chat.friends(3);
    await sent(ana, bia, 'oi bia');
    await sent(theo, ana, 'oi ana');
    await sent(bia, theo, 'fica');

    await chat.deleteAccount(ana);
    await vi.waitFor(
      async () => expect((await chat.listLines({ userId: bia, withId: ana })).lines).toEqual([]),
      READ_WITHIN_MS,
    );
    expect((await chat.listLines({ userId: theo, withId: ana })).lines).toEqual([]);
    expect((await chat.listUnread({ userId: bia })).withIds).toEqual([]);
    expect(await denial(bia, ana, 'volta')).toBe(LineDenial.LINE_DENIAL_NOT_FRIENDS);
    expect((await chat.listLines({ userId: theo, withId: bia })).lines).toHaveLength(1);

    // Nor does a page left open bring their choices back.
    await chat.saveChatSettings({ userId: ana, audience: Audience.AUDIENCE_ALL_FRIENDS });
    expect((await chat.getChatSettings({ userId: ana })).audience).toBe(
      Audience.AUDIENCE_CHAT_LIST,
    );
  });

  test('a line written after the conversation was erased goes, however far it had gone', async () => {
    const [ana, bia] = chat.friends(2);
    const store = chat.service.get(LineStore);
    const conversationId = conversationOf(ana, bia);
    const number = 25_000n;
    await store.write(conversationId, { number, authorId: ana, text: 'oi', sentAt: new Date() });
    await store.erase(ana, bia, number);
    expect(await store.before(conversationId, number + 1n, 1)).toEqual([]);
  });
});

test('a null character never gets in, or the report of the line could not be written', async () => {
  const [ana, bia] = chat.friends(2);
  expect((await sent(ana, bia, 'oi\0 bia')).html).toBe('oi bia');
});

function send(senderId: string, toId: string, text: string, clientId: string = randomUUID()) {
  return chat.sendLine({ senderId, toId, clientId, text });
}

async function sent(
  senderId: string,
  toId: string,
  text: string,
  clientId: string = randomUUID(),
): Promise<Line> {
  const { outcome } = await send(senderId, toId, text, clientId);
  if (outcome?.$case !== 'sent') throw new Error(`Not sent: ${JSON.stringify(outcome)}`);
  return outcome.value;
}

async function denial(senderId: string, toId: string, text: string) {
  const { outcome } = await send(senderId, toId, text);
  return outcome?.$case === 'denial' ? outcome.value : undefined;
}
