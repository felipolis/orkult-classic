import { status } from '@grpc/grpc-js';
import { Audience, Choice, Presence } from '@orkult/contracts/chat';
import { AWAY_AFTER_SECONDS } from '@orkult/contracts/chat-rules';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { type Chat, startChat } from './support/chat.js';

/** The pages closed without a word are looked for every 15 seconds. */
const SWEPT_WITHIN_MS = 30_000;

let chat: Chat;

beforeAll(async () => {
  chat = await startChat();
}, 240_000);

afterAll(async () => {
  await chat?.stop();
});

describe('who sees whom on line', () => {
  test('a friend on the chat list sees the person, with what they show', async () => {
    const [bia, theo] = chat.friends(2);
    await chat.keepOnline({ userId: bia, idleSeconds: 0 });

    expect(await seenBy(theo)).toEqual([{ userId: bia, presence: Presence.PRESENCE_AVAILABLE }]);
    expect(await seenBy(bia)).toEqual([]);
  });

  test('away by itself after ten minutes without a touch, and back on the next', async () => {
    const [bia, theo] = chat.friends(2);
    await chat.keepOnline({ userId: bia, idleSeconds: AWAY_AFTER_SECONDS });
    expect(await seenBy(theo)).toEqual([{ userId: bia, presence: Presence.PRESENCE_AWAY }]);

    await chat.keepOnline({ userId: bia, idleSeconds: 3 });
    expect(await seenBy(theo)).toEqual([{ userId: bia, presence: Presence.PRESENCE_AVAILABLE }]);
  });

  test('busy stays busy, idle or not; appearing off line hides the person', async () => {
    const [bia, theo] = chat.friends(2);
    await chat.choosePresence({ userId: bia, choice: Choice.CHOICE_BUSY });
    await chat.keepOnline({ userId: bia, idleSeconds: AWAY_AFTER_SECONDS * 2 });
    expect(await seenBy(theo)).toEqual([{ userId: bia, presence: Presence.PRESENCE_BUSY }]);

    await chat.choosePresence({ userId: bia, choice: Choice.CHOICE_OFFLINE });
    expect(await seenBy(theo)).toEqual([]);
    // Hidden, bia still sees her friends.
    await chat.keepOnline({ userId: theo, idleSeconds: 0 });
    expect(await seenBy(bia)).toEqual([{ userId: theo, presence: Presence.PRESENCE_AVAILABLE }]);
    expect((await chat.listOnline({ userId: bia })).choice).toBe(Choice.CHOICE_OFFLINE);
  });

  test('only the friends on the list see the person, unless they chose all friends', async () => {
    const bia = chat.newPerson();
    const listed = Array.from({ length: 51 }, () => chat.newPerson());
    for (const friend of listed) chat.befriend(bia, friend);
    // A best friend ranks above the others, who are ranked by id among themselves.
    const last = listed.at(-1) ?? '';
    chat.bestFriend(bia, last);
    await chat.keepOnline({ userId: bia, idleSeconds: 0 });

    const { onList, offList } = await chat.listChatFriends({ userId: bia });
    expect(onList[0]).toBe(last);
    expect(onList).toHaveLength(50);
    expect(offList).toHaveLength(1);
    const outside = offList[0] ?? '';
    expect(await seenBy(outside)).toEqual([]);
    expect(await seenBy(last)).toHaveLength(1);

    await chat.saveChatSettings({ userId: bia, audience: Audience.AUDIENCE_ALL_FRIENDS });
    expect(await seenBy(outside)).toEqual([{ userId: bia, presence: Presence.PRESENCE_AVAILABLE }]);
    expect((await chat.getChatSettings({ userId: bia })).audience).toBe(
      Audience.AUDIENCE_ALL_FRIENDS,
    );
  });

  test('nobody either of them ignores, and nobody who is not a friend', async () => {
    const [bia, theo, nina] = chat.friends(3);
    chat.ignore(theo, bia);
    await chat.keepOnline({ userId: bia, idleSeconds: 0 });
    expect(await seenBy(theo)).toEqual([]);
    expect(await seenBy(nina)).toHaveLength(1);

    chat.unfriend(bia, nina);
    expect(await seenBy(nina)).toEqual([]);
    expect((await chat.presenceAmong({ viewerId: nina, userIds: [bia] })).online).toEqual([]);
  });

  test('a profile asks about one person', async () => {
    const [bia, theo, nina] = chat.friends(3);
    await chat.keepOnline({ userId: bia, idleSeconds: 0 });
    expect((await chat.presenceAmong({ viewerId: theo, userIds: [bia, nina] })).online).toEqual([
      { userId: bia, presence: Presence.PRESENCE_AVAILABLE },
    ]);
  });
});

describe('telling the open pages', () => {
  test('a change is told to the friends who see the person and have a page open', async () => {
    const [bia, theo, nina] = chat.friends(3);
    await chat.keepOnline({ userId: theo, idleSeconds: 0 });
    await clearNotices(bia, theo, nina);

    await chat.keepOnline({ userId: bia, idleSeconds: 0 });
    expect(await chat.liveNotices(theo)).toEqual([{ changed: 'presence' }]);
    // Nina has no page open.
    expect(await chat.liveNotices(nina)).toEqual([]);

    // The same again changes nothing, so nobody is told.
    await chat.keepOnline({ userId: bia, idleSeconds: 30 });
    expect(await chat.liveNotices(theo)).toEqual([]);

    await chat.choosePresence({ userId: bia, choice: Choice.CHOICE_BUSY });
    expect(await chat.liveNotices(theo)).toEqual([{ changed: 'presence' }]);
    expect(await chat.liveNotices(bia)).toEqual([{ changed: 'presence' }]);
  });

  test('a page closed without a word: friends see the person go off line', async () => {
    const [bia, theo] = chat.friends(2);
    await chat.keepOnline({ userId: bia, idleSeconds: 0 });
    await chat.keepOnline({ userId: theo, idleSeconds: 0 });
    await clearNotices(theo);
    // As if the last sign came long ago.
    await chat.redis.zAdd('chat:online', { score: Date.now() - 1_000, value: bia });

    await vi.waitFor(
      async () => expect(await chat.liveNotices(theo)).toEqual([{ changed: 'presence' }]),
      SWEPT_WITHIN_MS,
    );
    expect(await seenBy(theo)).toEqual([]);
  }, 60_000);

  test('someone hidden as off-line leaves without a word', async () => {
    const [bia, theo] = chat.friends(2);
    await chat.keepOnline({ userId: bia, idleSeconds: 0 });
    await chat.choosePresence({ userId: bia, choice: Choice.CHOICE_OFFLINE });
    await chat.keepOnline({ userId: theo, idleSeconds: 0 });
    await clearNotices(theo);
    await chat.redis.zAdd('chat:online', { score: Date.now() - 1_000, value: bia });

    await vi.waitFor(
      async () => expect(await chat.redis.zScore('chat:online', bia)).toBeNull(),
      SWEPT_WITHIN_MS,
    );
    expect(await chat.liveNotices(theo)).toEqual([]);
  }, 60_000);
});

describe('requests that make no sense', () => {
  test('an unknown choice or audience is refused', async () => {
    const [bia] = chat.friends(2);
    await expect(chat.choosePresence({ userId: bia, choice: 9 as Choice })).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
    await expect(chat.saveChatSettings({ userId: bia, audience: 0 })).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });
});

async function seenBy(viewerId: string) {
  return (await chat.listOnline({ userId: viewerId })).friends;
}

async function clearNotices(...userIds: string[]) {
  for (const userId of userIds) await chat.liveNotices(userId);
}
