import { status } from '@grpc/grpc-js';
import { AnswerOutcome, PendingRequest, RequestOutcome } from '@orkult/contracts/friends';
import { FRIENDS_BOX_SIZE, MAX_BOOKMARKS } from '@orkult/contracts/people-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { type Amigos, startAmigos } from './support/amigos.js';

let amigos: Amigos;

beforeAll(async () => {
  amigos = await startAmigos();
}, 120_000);

afterAll(() => amigos.stop());

describe('bookmarks', () => {
  test('are private, the newest first, and leave with either person', async () => {
    const [ana, bia, caio] = await people(3);
    const set = (bookmarkedId: string, on = true) =>
      amigos.setBookmark({ userId: ana, bookmarkedId, on });
    await set(bia);
    await set(caio);
    await set(caio);

    expect(await bookmarksOf(ana)).toEqual([caio, bia]);
    expect(await relation(ana, bia)).toMatchObject({ bookmarked: true });
    expect(await relation(bia, ana)).toMatchObject({ bookmarked: false });
    expect(await amigos.announced()).toEqual([]);

    await set(caio, false);
    expect(await bookmarksOf(ana)).toEqual([bia]);
    expect(await relation(ana, caio)).toMatchObject({ bookmarked: false });
    await expect(set(ana)).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test(`hold ${MAX_BOOKMARKS} people, even with many added at once`, async () => {
    const [ana, ...others] = await people(5);
    await amigos.database.query(
      `INSERT INTO bookmarks (user_id, bookmarked_id)
       SELECT $1, 700000 + n FROM generate_series(1, $2::int) AS n`,
      [ana, MAX_BOOKMARKS - 1],
    );
    const added = await Promise.all(
      others.map((bookmarkedId) => amigos.setBookmark({ userId: ana, bookmarkedId, on: true })),
    );
    expect(added.filter(({ set }) => set)).toHaveLength(1);
    expect(await bookmarksOf(ana)).toHaveLength(MAX_BOOKMARKS);
  });
});

test('friends in common: how many, and the first of them, but not the two themselves', async () => {
  const [ana, bia, caio, davi] = await people(4);
  await befriend(ana, bia);
  for (const friend of [caio, davi]) {
    await befriend(ana, friend);
    await befriend(bia, friend);
  }
  const mutual = (viewerId: string, ownerId: string) => amigos.mutualFriends({ viewerId, ownerId });

  expect(await mutual(ana, bia)).toEqual({ userIds: [davi, caio], total: 2 });
  expect(await mutual(caio, davi)).toMatchObject({ total: 2 });

  await amigos.database.query(
    `INSERT INTO friendships (user_id, friend_id)
     SELECT person, 710000 + n FROM generate_series(1, 20) AS n, unnest($1::bigint[]) AS person`,
    [[ana, bia]],
  );
  const many = await mutual(ana, bia);
  expect(many.total).toBe(22);
  expect(many.userIds).toHaveLength(FRIENDS_BOX_SIZE);
});

test('many friends go in one more group, and nobody who is not a friend', async () => {
  const [ana, bia, caio, davi] = await people(4);
  await befriend(ana, bia);
  await befriend(ana, caio);
  await befriend(davi, bia);
  const [best, family] = await groupsOf(ana);
  await amigos.setFriendGroups({ ownerId: ana, friendId: bia, groupIds: [family ?? ''] });

  const friendIds = [bia, caio, davi];
  await amigos.addToGroup({ ownerId: ana, groupId: best ?? '', friendIds });
  await amigos.addToGroup({ ownerId: ana, groupId: best ?? '', friendIds });
  // Somebody else's group stays as it was.
  await amigos.addToGroup({ ownerId: davi, groupId: best ?? '', friendIds });

  const { groups } = await amigos.listGroups({ ownerId: ana, friendId: bia });
  expect(groups.slice(0, 2)).toMatchObject([
    { members: 2, hasFriend: true },
    { members: 1, hasFriend: true },
  ]);
});

describe('denunciar spam', () => {
  const kind = ContentKind.CONTENT_KIND_FRIEND_REQUEST;
  const waiting = async (userId: string) =>
    (await amigos.listRequests({ userId })).requests.map(({ fromUserId }) => fromUserId);
  const spam = async (userId: string) =>
    (await amigos.listReportedRequests({ userId })).requests.map(({ fromUserId }) => fromUserId);

  test('the request goes to the folder and to the staff once, and the sender still sees it wait', async () => {
    const [ana, bia, caio] = await people(3);
    await amigos.requestFriendship({
      fromUserId: bia,
      toUserId: ana,
      message: 'Compre já!',
      knowsEmail: false,
    });
    await ask(caio, ana);
    await amigos.reports();
    const report = () => amigos.reportRequest({ userId: ana, fromUserId: bia });

    const answers = await Promise.all([report(), report(), report()]);

    expect(answers.filter(({ reported }) => reported)).toHaveLength(1);
    expect(await waiting(ana)).toEqual([caio]);
    expect(await spam(ana)).toEqual([bia]);
    expect(await amigos.reports()).toMatchObject([
      {
        key: `${kind}:${bia}:${ana}`,
        report: {
          content: { kind, id: `${bia}:${ana}`, authorId: bia },
          reporterId: ana,
          reason: Reason.REASON_SPAM,
          evidence: { text: 'Compre já!' },
        },
      },
    ]);
    expect(await relation(bia, ana)).toMatchObject({
      pending: PendingRequest.PENDING_REQUEST_FROM_VIEWER,
    });
    expect(await relation(ana, bia)).toMatchObject({
      pending: PendingRequest.PENDING_REQUEST_NONE,
    });

    // Asking again does not bring it back, and it can no longer be answered.
    await ask(bia, ana);
    expect(await waiting(ana)).toEqual([caio]);
    const answer = { userId: ana, fromUserId: bia, accept: true, groupIds: [] };
    expect((await amigos.answerRequest(answer)).outcome).toBe(
      AnswerOutcome.ANSWER_OUTCOME_NO_REQUEST,
    );
  });

  test('only a request one received; the owner or the staff empties the folder', async () => {
    const [ana, bia, caio] = await people(3);
    await ask(bia, ana);
    await ask(caio, ana);
    expect(await amigos.reportRequest({ userId: bia, fromUserId: ana })).toEqual({
      reported: false,
    });
    await amigos.deleteReportedRequests({ userId: ana, fromUserIds: [bia, caio] });
    expect((await waiting(ana)).sort()).toEqual([bia, caio].sort());

    await amigos.reportRequest({ userId: ana, fromUserId: bia });
    await amigos.reportRequest({ userId: ana, fromUserId: caio });
    await amigos.deleteReportedRequests({ userId: ana, fromUserIds: [bia] });
    expect(await spam(ana)).toEqual([caio]);
    await amigos.removedByStaff({ kind, id: `${caio}:${ana}`, authorId: caio, placeId: '' });
    await vi.waitFor(async () => expect(await spam(ana)).toEqual([]), 20_000);
  });
});

describe('who may ask to be friends', () => {
  test('only people from the countries chosen, friends of friends and who knows the e-mail', async () => {
    const [ana, bia, caio] = await people(3);
    const [john, jane] = [await amigos.newPerson('John'), await amigos.newPerson('Jane')];
    for (const [userId, name] of [
      [john, 'John'],
      [jane, 'Jane'],
    ] as const) {
      await amigos.name(userId, name, 'Doe', false, 'US');
    }
    const requesters = async () => (await amigos.getRequesters({ userId: ana })).countries;
    expect(await requesters()).toEqual([]);
    expect(await relation(john, ana)).toMatchObject({ needsEmail: false });

    await amigos.setRequesters({ userId: ana, countries: ['BR', 'PT'] });
    expect(await requesters()).toEqual(['BR', 'PT']);
    expect(await relation(john, ana)).toMatchObject({ needsEmail: true });
    expect(await ask(john, ana)).toBe(RequestOutcome.REQUEST_OUTCOME_NEEDS_EMAIL);
    expect((await amigos.listRequests({ userId: ana })).requests).toEqual([]);
    expect(await ask(john, ana, true)).toBe(RequestOutcome.REQUEST_OUTCOME_SENT);
    expect(await ask(bia, ana)).toBe(RequestOutcome.REQUEST_OUTCOME_SENT);

    // A friend of a friend comes in from anywhere.
    await befriend(ana, caio);
    await befriend(caio, jane);
    expect(await relation(jane, ana)).toMatchObject({ needsEmail: false });
    expect(await ask(jane, ana)).toBe(RequestOutcome.REQUEST_OUTCOME_SENT);

    await amigos.setRequesters({ userId: ana, countries: [] });
    expect(await requesters()).toEqual([]);
    await expect(
      amigos.setRequesters({ userId: ana, countries: ['Brasil'] }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test('whoever was asked first answers with a request of their own, from anywhere', async () => {
    const [ana] = await people(1);
    const john = await amigos.newPerson('John');
    await amigos.name(john, 'John', 'Doe', false, 'US');
    await amigos.setRequesters({ userId: ana, countries: ['BR'] });
    await ask(ana, john);
    expect(await ask(john, ana)).toBe(RequestOutcome.REQUEST_OUTCOME_BECAME_FRIENDS);
  });
});

async function people(count: 1): Promise<[string]>;
async function people(count: 3): Promise<[string, string, string]>;
async function people(count: 4): Promise<[string, string, string, string]>;
async function people(count: 5): Promise<[string, ...string[]]>;
async function people(count: number): Promise<string[]> {
  return Promise.all(Array.from({ length: count }, () => amigos.newPerson()));
}

async function ask(fromUserId: string, toUserId: string, knowsEmail = false) {
  const request = { fromUserId, toUserId, message: '', knowsEmail };
  return (await amigos.requestFriendship(request)).outcome;
}

async function befriend(a: string, b: string): Promise<void> {
  await ask(a, b);
  const { outcome } = await amigos.answerRequest({
    userId: b,
    fromUserId: a,
    accept: true,
    groupIds: [],
  });
  expect(outcome).toBe(AnswerOutcome.ANSWER_OUTCOME_FRIENDS);
}

function relation(viewerId: string, ownerId: string) {
  return amigos.getRelation({ viewerId, ownerId });
}

async function bookmarksOf(userId: string): Promise<string[]> {
  return (await amigos.listBookmarks({ userId })).userIds;
}

async function groupsOf(ownerId: string): Promise<string[]> {
  return (await amigos.listGroups({ ownerId })).groups.map(({ groupId }) => groupId);
}
