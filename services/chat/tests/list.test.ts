import { randomUUID } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { CHAT_LIST_SIZE } from '@orkult/contracts/chat-rules';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { type Chat, startChat } from './support/chat.js';

/** The first event waits for Kafka to hand the topics to the service. */
const READ_WITHIN_MS = 30_000;

let chat: Chat;

beforeAll(async () => {
  chat = await startChat();
}, 240_000);

afterAll(async () => {
  await chat?.stop();
});

describe('ranking the chat list', () => {
  test('best friends first, then whom the person writes scraps to, then friends in common', async () => {
    const owner = chat.newPerson();
    const [best, written, common, plain] = chat.newPeople(4);
    for (const friend of [best, written, common, plain]) chat.befriend(owner, friend);
    chat.bestFriend(owner, best);
    // Two friends in common with the owner.
    chat.befriend(common, plain);
    chat.befriend(common, written);
    const [first, second] = [randomUUID(), randomUUID()];
    await chat.scrapSent(owner, written, first);
    await chat.scrapSent(owner, written, second);
    // Read twice, still two; hidden ones and scraps to oneself count for nothing.
    await chat.scrapSent(owner, written, first);
    await chat.scrapSent(owner, plain, randomUUID(), true);
    await chat.scrapSent(owner, owner, randomUUID());

    await vi.waitFor(async () => {
      const { rows } = await chat.database.query('SELECT owner_id FROM recent_scraps');
      expect(rows).toHaveLength(2);
    }, READ_WITHIN_MS);

    expect((await chat.listChatFriends({ userId: owner })).onList).toEqual([
      best,
      written,
      common,
      plain,
    ]);
  });

  test(`at most ${CHAT_LIST_SIZE} by ranking, plus those put on by hand`, async () => {
    const owner = chat.newPerson();
    const friends = Array.from({ length: CHAT_LIST_SIZE + 3 }, () => chat.newPerson());
    for (const friend of friends) chat.befriend(owner, friend);

    const first = await chat.listChatFriends({ userId: owner });
    expect(first.onList).toHaveLength(CHAT_LIST_SIZE);
    expect(first.offList).toHaveLength(3);

    const [added = ''] = first.offList;
    const [removed = ''] = first.onList;
    await chat.changeChatList({ userId: owner, friendId: added, onList: true });
    await chat.changeChatList({ userId: owner, friendId: removed, onList: false });
    const changed = await chat.listChatFriends({ userId: owner });
    expect(changed.onList).toContain(added);
    expect(changed.onList).not.toContain(removed);
    expect(changed.offList).toContain(removed);

    // A day later the list is ranked again, and the choices stay.
    await rankedLongAgo(owner);
    const next = await chat.listChatFriends({ userId: owner });
    expect(next.onList).toContain(added);
    expect(next.onList).not.toContain(removed);
    expect(next.onList).toHaveLength(CHAT_LIST_SIZE);
  });

  test('a new friend is on the list at once, and leaves it with the friendship', async () => {
    const [ana, bia] = chat.newPeople(2);
    // Both lists were ranked when there was nobody to rank.
    await chat.keepOnline({ userId: ana, idleSeconds: 0 });
    await chat.keepOnline({ userId: bia, idleSeconds: 0 });
    await chat.liveNotices(ana);

    await chat.announceFriends(ana, bia);
    await vi.waitFor(async () => {
      expect((await chat.listChatFriends({ userId: ana })).onList).toEqual([bia]);
      expect((await chat.listChatFriends({ userId: bia })).onList).toEqual([ana]);
    }, READ_WITHIN_MS);
    expect(await chat.liveNotices(ana)).toContainEqual({ changed: 'presence' });
    expect((await chat.listOnline({ userId: ana })).friends.map(({ userId }) => userId)).toEqual([
      bia,
    ]);

    await chat.announceUnfriended(bia, ana);
    await vi.waitFor(async () => {
      const { rows } = await chat.database.query(
        'SELECT 1 FROM lists WHERE owner_id = ANY($1::bigint[])',
        [[ana, bia]],
      );
      expect(rows).toEqual([]);
    }, READ_WITHIN_MS);
  });

  test('someone who is not a friend cannot go on the list', async () => {
    const owner = chat.newPerson();
    const stranger = chat.newPerson();
    await expect(
      chat.changeChatList({ userId: owner, friendId: stranger, onList: true }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test('a friend no longer a friend leaves the list at the next ranking', async () => {
    const owner = chat.newPerson();
    const [stays, goes] = chat.newPeople(2);
    chat.befriend(owner, stays);
    chat.befriend(owner, goes);
    await chat.changeChatList({ userId: owner, friendId: goes, onList: true });
    expect((await chat.listChatFriends({ userId: owner })).onList).toHaveLength(2);

    chat.unfriend(owner, goes);
    // Shown at once, even before the ranking.
    expect((await chat.listChatFriends({ userId: owner })).onList).toEqual([stays]);
    await rankedLongAgo(owner);
    await chat.listChatFriends({ userId: owner });
    const { rows } = await chat.database.query(
      'SELECT friend_id::text AS id FROM list_choices WHERE owner_id = $1',
      [owner],
    );
    expect(rows).toEqual([]);
  });

  test('many pages at once rank the list once, without a fight', async () => {
    const owner = chat.newPerson();
    for (let at = 0; at < 5; at += 1) chat.befriend(owner, chat.newPerson());
    const answers = await Promise.all(
      Array.from({ length: 8 }, () => chat.keepOnline({ userId: owner, idleSeconds: 0 })),
    );
    expect(answers).toHaveLength(8);
    const { rows } = await chat.database.query(
      'SELECT count(*)::int AS n FROM lists WHERE owner_id = $1',
      [owner],
    );
    expect(rows[0]?.n).toBe(5);
  });
});

/** As if the list had been ranked a day and a minute ago. */
async function rankedLongAgo(ownerId: string): Promise<void> {
  await chat.database.query(
    `UPDATE lists_ranked SET ranked_at = now() - interval '1 day 1 minute' WHERE owner_id = $1`,
    [ownerId],
  );
}
