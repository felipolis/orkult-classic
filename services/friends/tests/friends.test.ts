import { status } from '@grpc/grpc-js';
import {
  AnswerOutcome,
  GroupDenial,
  PendingRequest,
  Relation,
  RequestOutcome,
  StarterGroup,
} from '@orkult/contracts/friends';
import {
  FRIENDS_PER_PAGE,
  INVITATIONS_PER_DAY,
  MAX_FRIENDS,
  MAX_GROUPS,
  REQUESTS_PER_DAY,
} from '@orkult/contracts/people-rules';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { ExpiredRowsCleaner } from '../src/lifecycle/expired-rows.cleaner.js';
import { type Amigos, startAmigos } from './support/amigos.js';

let amigos: Amigos;

beforeAll(async () => {
  amigos = await startAmigos();
}, 120_000);

afterAll(() => amigos.stop());

/** The groups every account starts with. */
const STARTER_GROUPS = 5;

beforeEach(async () => {
  await amigos.announced();
});

describe('asking to be friends', () => {
  test('a request waits for an answer, and accepting makes them friends on both sides', async () => {
    const [ana, bia] = await people(2);

    expect(await ask(ana, bia, 'oi, lembra de mim?')).toBe(RequestOutcome.REQUEST_OUTCOME_SENT);
    expect(await amigos.listRequests({ userId: bia })).toEqual({
      requests: [{ fromUserId: ana, message: 'oi, lembra de mim?' }],
    });
    expect((await amigos.getRelation({ viewerId: ana, ownerId: bia })).pending).toBe(
      PendingRequest.PENDING_REQUEST_FROM_VIEWER,
    );
    expect((await amigos.getRelation({ viewerId: bia, ownerId: ana })).pending).toBe(
      PendingRequest.PENDING_REQUEST_FROM_OWNER,
    );

    const [starter] = (await amigos.listGroups({ ownerId: bia })).groups;
    expect(await answer(bia, ana, true, [starter?.groupId ?? ''])).toBe(
      AnswerOutcome.ANSWER_OUTCOME_FRIENDS,
    );

    for (const [viewerId, ownerId] of [
      [ana, bia],
      [bia, ana],
    ] as const) {
      expect(await amigos.getRelation({ viewerId, ownerId })).toMatchObject({
        relation: Relation.RELATION_FRIEND,
        pending: PendingRequest.PENDING_REQUEST_NONE,
      });
    }
    expect(await amigos.listRequests({ userId: bia })).toEqual({ requests: [] });
    expect((await amigos.listGroups({ ownerId: bia, friendId: ana })).groups[0]).toEqual({
      groupId: starter?.groupId,
      name: '',
      members: 1,
      hasFriend: true,
      starter: StarterGroup.STARTER_GROUP_BEST_FRIENDS,
    });
    expect(await amigos.announced()).toEqual([
      {
        $case: 'requestSent',
        value: { fromUserId: ana, toUserId: bia, message: 'oi, lembra de mim?' },
      },
      { $case: 'created', value: { requesterId: ana, accepterId: bia } },
    ]);
  });

  test('asking someone who had already asked makes them friends at once', async () => {
    const [ana, bia] = await people(2);
    await ask(ana, bia);

    expect(await ask(bia, ana)).toBe(RequestOutcome.REQUEST_OUTCOME_BECAME_FRIENDS);
    expect(await ask(bia, ana)).toBe(RequestOutcome.REQUEST_OUTCOME_ALREADY_FRIENDS);
  });

  test('asking twice sends one request, and a declined one can be sent again', async () => {
    const [ana, bia] = await people(2);
    await ask(ana, bia);
    await ask(ana, bia);
    expect(await amigos.announced()).toHaveLength(1);

    expect(await answer(bia, ana, false)).toBe(AnswerOutcome.ANSWER_OUTCOME_DECLINED);
    expect(await answer(bia, ana, true)).toBe(AnswerOutcome.ANSWER_OUTCOME_NO_REQUEST);
    expect(await amigos.getRelation({ viewerId: ana, ownerId: bia })).toMatchObject({
      relation: Relation.RELATION_NONE,
      pending: PendingRequest.PENDING_REQUEST_NONE,
    });
    await ask(ana, bia);
    expect(await amigos.listRequests({ userId: bia })).toMatchObject({
      requests: [{ fromUserId: ana }],
    });
  });

  test('a request nobody answers in 30 days goes away', async () => {
    const [ana, bia] = await people(2);
    await ask(ana, bia);
    await amigos.database.query(
      "UPDATE requests SET expires_at = now() - interval '1 second' WHERE from_id = $1",
      [ana],
    );

    expect(await amigos.listRequests({ userId: bia })).toEqual({ requests: [] });
    expect(await answer(bia, ana, true)).toBe(AnswerOutcome.ANSWER_OUTCOME_NO_REQUEST);
    await amigos.service.get(ExpiredRowsCleaner).clean();
    const { rowCount } = await amigos.database.query('SELECT FROM requests WHERE from_id = $1', [
      ana,
    ]);
    expect(rowCount).toBe(0);
    expect(await ask(ana, bia)).toBe(RequestOutcome.REQUEST_OUTCOME_SENT);
  });

  test.each([
    ['nobody is their own friend', (ana: string) => ask(ana, ana)],
    ['a message has at most 100 characters', (ana: string) => ask(ana, '9', 'a'.repeat(101))],
    ['an id is a number', (ana: string) => ask(ana, 'bia')],
  ])('%s', async (_, call) => {
    const [ana] = await people(1);
    await expect(call(ana)).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});

describe('ignoring', () => {
  test('the ignored person sees the request waiting, and it never arrives', async () => {
    const [ana, bia] = await people(2);
    await amigos.ignore({ userId: bia, ignoredId: ana });

    expect(await ask(ana, bia)).toBe(RequestOutcome.REQUEST_OUTCOME_SENT);
    expect(await amigos.listRequests({ userId: bia })).toEqual({ requests: [] });
    expect(await amigos.announced()).toEqual([]);
    expect(await amigos.getRelation({ viewerId: ana, ownerId: bia })).toMatchObject({
      pending: PendingRequest.PENDING_REQUEST_FROM_VIEWER,
    });
    expect(await amigos.getRelation({ viewerId: bia, ownerId: ana })).toMatchObject({
      pending: PendingRequest.PENDING_REQUEST_NONE,
    });
    expect(await answer(bia, ana, true)).toBe(AnswerOutcome.ANSWER_OUTCOME_NO_REQUEST);
    expect(await ask(bia, ana)).toBe(RequestOutcome.REQUEST_OUTCOME_YOU_IGNORE);
    expect(await amigos.getRelation({ viewerId: ana, ownerId: bia })).toMatchObject({
      ownerIgnoresViewer: true,
      viewerIgnoresOwner: false,
      bookmarked: false,
      needsEmail: false,
    });
  });

  test("ignoring hides the request waiting and leaves one's own as it was", async () => {
    const [ana, bia, caio] = await people(3);
    await ask(ana, bia);
    await ask(bia, caio);
    await amigos.ignore({ userId: bia, ignoredId: ana });
    await amigos.ignore({ userId: bia, ignoredId: caio });

    expect(await amigos.listRequests({ userId: bia })).toEqual({ requests: [] });
    expect(await amigos.listRequests({ userId: caio })).toMatchObject({
      requests: [{ fromUserId: bia }],
    });
    expect(await amigos.listIgnored({ userId: bia })).toEqual({ userIds: [caio, ana] });

    // The request kept shows up again, with no new e-mail.
    await amigos.stopIgnoring({ userId: bia, ignoredId: ana });
    expect(await amigos.listRequests({ userId: bia })).toMatchObject({
      requests: [{ fromUserId: ana }],
    });
  });

  test('services ask who ignores someone; the answer never reaches the ignored one', async () => {
    const [ana, bia, caio, duda] = await people(4);
    await amigos.ignore({ userId: bia, ignoredId: ana });
    await amigos.ignore({ userId: duda, ignoredId: ana });
    await amigos.ignore({ userId: caio, ignoredId: bia });

    const { userIds } = await amigos.whoIgnores({ userId: ana, among: [bia, caio, duda] });
    expect(userIds.sort()).toEqual([bia, duda].sort());
    expect(await amigos.whoIgnores({ userId: ana, among: [] })).toEqual({ userIds: [] });
  });
});

describe('for the chat', () => {
  test('only friends may talk, and neither may ignore the other', async () => {
    const [ana, bia, caio, duda, edu] = await people(5);
    for (const friend of [bia, caio, duda]) await befriend(ana, friend);
    await amigos.ignore({ userId: caio, ignoredId: ana });
    await amigos.ignore({ userId: ana, ignoredId: duda });

    const { userIds } = await amigos.closeFriends({ userId: ana, among: [bia, caio, duda, edu] });
    expect(userIds).toEqual([bia]);
  });

  test('each friend, whether a best friend, and the friends the two have in common', async () => {
    const [ana, bia, caio, duda] = await people(4);
    for (const friend of [bia, caio, duda]) await befriend(ana, friend);
    await befriend(bia, caio);
    await befriend(bia, duda);
    const best = (await amigos.listGroups({ ownerId: ana })).groups.find(
      ({ starter }) => starter === StarterGroup.STARTER_GROUP_BEST_FRIENDS,
    );
    await amigos.setFriendGroups({ ownerId: ana, friendId: caio, groupIds: [best?.groupId ?? ''] });

    const { candidates } = await amigos.chatCandidates({ userId: ana });
    expect(candidates.sort((a, b) => a.friendId.localeCompare(b.friendId))).toEqual(
      [
        { friendId: bia, bestFriend: false, friendsInCommon: 2 },
        { friendId: caio, bestFriend: true, friendsInCommon: 1 },
        { friendId: duda, bestFriend: false, friendsInCommon: 1 },
      ].sort((a, b) => a.friendId.localeCompare(b.friendId)),
    );
  });
});

describe('friends and friends of friends', () => {
  test('pages in alphabetical order, with the friends in common', async () => {
    const owner = await amigos.newPerson('Dona', 'Página');
    const viewer = await amigos.newPerson('Visita', 'Curiosa');
    const names = Array.from({ length: FRIENDS_PER_PAGE + 3 }, (_, index) =>
      `${String.fromCharCode(90 - index)}é`.normalize(),
    );
    const friendIds = await Promise.all(names.map((name) => amigos.newPerson(name, 'Silva')));
    for (const friendId of friendIds) await befriend(owner, friendId);
    await befriend(viewer, friendIds[0] ?? '');
    await befriend(viewer, friendIds[5] ?? '');

    const first = await amigos.listFriends({ ownerId: owner, viewerId: viewer, page: 1 });
    const second = await amigos.listFriends({ ownerId: owner, viewerId: viewer, page: 2 });
    expect(first.total).toBe(names.length);
    expect([...first.userIds, ...second.userIds]).toEqual(friendIds.toReversed());
    expect(new Set(first.mutualIds)).toEqual(new Set([friendIds[0], friendIds[5]]));
    expect((await amigos.getRelation({ viewerId: viewer, ownerId: owner })).relation).toBe(
      Relation.RELATION_FRIEND_OF_FRIEND,
    );
    expect((await amigos.friendsBox({ ownerId: owner })).userIds[0]).toBe(friendIds.at(-1));
  });

  test('ending a friendship ends it on both sides, and takes the friend out of groups', async () => {
    const [ana, bia, caio] = await people(3);
    await befriend(ana, bia);
    await befriend(bia, caio);
    const { groups } = await amigos.listGroups({ ownerId: ana });
    await amigos.setFriendGroups({
      ownerId: ana,
      friendId: bia,
      groupIds: [groups[0]?.groupId ?? ''],
    });
    expect((await amigos.getRelation({ viewerId: ana, ownerId: caio })).relation).toBe(
      Relation.RELATION_FRIEND_OF_FRIEND,
    );
    await amigos.announced();

    await amigos.removeFriend({ userId: bia, friendId: ana });

    expect((await amigos.getRelation({ viewerId: ana, ownerId: bia })).relation).toBe(
      Relation.RELATION_NONE,
    );
    expect((await amigos.getRelation({ viewerId: ana, ownerId: caio })).relation).toBe(
      Relation.RELATION_NONE,
    );
    expect((await amigos.listGroups({ ownerId: ana })).groups[0]?.members).toBe(0);
    expect(await amigos.announced()).toEqual([
      { $case: 'removed', value: { userId: bia, friendId: ana } },
    ]);
  });

  test('only the owner sees a group, and only friends go in one', async () => {
    const [ana, bia, caio] = await people(3);
    await befriend(ana, bia);
    const { groups } = await amigos.listGroups({ ownerId: ana });
    const groupId = groups[0]?.groupId ?? '';

    await expect(
      amigos.listFriends({ ownerId: ana, viewerId: bia, page: 1, groupId }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
    expect(
      await amigos.setFriendGroups({ ownerId: ana, friendId: caio, groupIds: [groupId] }),
    ).toEqual({
      set: false,
    });
    expect(
      await amigos.setFriendGroups({ ownerId: caio, friendId: bia, groupIds: [groupId] }),
    ).toEqual({
      set: false,
    });

    // Bia is in Ana's group; Caio, also a friend of Bia, cannot learn that through his own list.
    await amigos.setFriendGroups({ ownerId: ana, friendId: bia, groupIds: [groupId] });
    await befriend(caio, bia);
    const caioList = await amigos.listFriends({ ownerId: caio, viewerId: caio, page: 1, groupId });
    expect(caioList).toMatchObject({ userIds: [], total: 0 });
  });
});

describe('groups', () => {
  test('every account starts with the five groups of 2008, even if Perfil says so twice', async () => {
    const ana = await amigos.newPerson('Ana', 'Lima');
    await amigos.name(ana, 'Ana', 'Lima', true);
    await amigos.name(ana, 'Ana', 'Souza');

    const groups = (await amigos.listGroups({ ownerId: ana })).groups;
    expect(groups.map(({ name, starter }) => ({ name, starter }))).toEqual(
      [
        StarterGroup.STARTER_GROUP_BEST_FRIENDS,
        StarterGroup.STARTER_GROUP_FAMILY,
        StarterGroup.STARTER_GROUP_FRIENDS,
        StarterGroup.STARTER_GROUP_SCHOOL,
        StarterGroup.STARTER_GROUP_WORK,
      ].map((starter) => ({ name: '', starter })),
    );

    const family = groups[1]?.groupId ?? '';
    expect(await amigos.renameGroup({ ownerId: ana, groupId: family, name: 'Lima' })).toEqual({});
    expect((await amigos.listGroups({ ownerId: ana })).groups.at(-1)).toMatchObject({
      groupId: family,
      name: 'Lima',
      starter: StarterGroup.STARTER_GROUP_UNSPECIFIED,
    });
  });

  test('friends among some people and groups: only the owner’s own friends, each once', async () => {
    const [ana, bia, caio, davi] = await people(4);
    await befriend(ana, bia);
    await befriend(ana, caio);
    await befriend(davi, bia);
    const groupId = (await amigos.listGroups({ ownerId: ana })).groups[0]?.groupId ?? '';
    const davisGroup = (await amigos.listGroups({ ownerId: davi })).groups[0]?.groupId ?? '';
    await amigos.setFriendGroups({ ownerId: ana, friendId: caio, groupIds: [groupId] });
    await amigos.setFriendGroups({ ownerId: davi, friendId: bia, groupIds: [davisGroup] });

    const { friendIds } = await amigos.friendsAmong({
      ownerId: ana,
      userIds: [bia, davi, ana],
      // Davi's group is no group of Ana's: Bia comes in once, as named.
      groupIds: [groupId, davisGroup],
    });
    expect(friendIds.toSorted()).toEqual([bia, caio].toSorted());
  });

  test('of many people, who are friends and who friends of friends, for the search', async () => {
    const [ana, bia, caio, davi, eva] = await people(5);
    await befriend(ana, bia);
    await befriend(bia, caio);
    // Davi is both: a friend counts as a friend.
    await befriend(ana, davi);
    await befriend(bia, davi);
    const relations = await amigos.relationsAmong({
      viewerId: ana,
      userIds: [ana, bia, caio, davi, eva],
    });
    expect(relations.friendIds.toSorted()).toEqual([bia, davi].toSorted());
    expect(relations.friendOfFriendIds).toEqual([caio]);
  });

  test("all of someone's friends, and nobody else, for the updates", async () => {
    const [ana, bia, caio, davi] = await people(4);
    await befriend(ana, bia);
    await befriend(caio, ana);
    await befriend(caio, davi);

    expect((await amigos.allFriends({ userId: ana })).userIds.toSorted()).toEqual(
      [bia, caio].toSorted(),
    );
    expect((await amigos.allFriends({ userId: davi })).userIds).toEqual([caio]);
  });

  test('a name is used once, whatever the case', async () => {
    const [ana] = await people(1);
    const created = await createGroup(ana, 'Escola');
    expect(created.outcome?.$case).toBe('group');
    expect((await createGroup(ana, ' ESCOLA ')).outcome).toEqual({
      $case: 'denial',
      value: GroupDenial.GROUP_DENIAL_NAME_TAKEN,
    });
    const other = await createGroup(ana, 'Trabalho');
    const otherId = other.outcome?.$case === 'group' ? other.outcome.value.groupId : '';
    expect(await amigos.renameGroup({ ownerId: ana, groupId: otherId, name: 'escola' })).toEqual({
      denial: GroupDenial.GROUP_DENIAL_NAME_TAKEN,
    });
    expect(await amigos.renameGroup({ ownerId: '9', groupId: otherId, name: 'Faculdade' })).toEqual(
      {
        denial: GroupDenial.GROUP_DENIAL_NO_GROUP,
      },
    );
  });
});

describe('at the same time', () => {
  test('"friends" and "not friends any more" go with the same key, whoever acted', async () => {
    const [ana, bia] = await people(2);
    await befriend(ana, bia);
    await amigos.removeFriend({ userId: ana, friendId: bia });

    const keys = (await amigos.announcedWithKeys())
      .filter(({ event }) => event?.$case === 'created' || event?.$case === 'removed')
      .map(({ key }) => key);
    expect(keys).toEqual([`${ana}:${bia}`, `${ana}:${bia}`]);
  });

  test('two people asking each other at once become friends once', async () => {
    for (let round = 0; round < 10; round += 1) {
      const [ana, bia] = await people(2);
      const outcomes = await Promise.all([ask(ana, bia), ask(bia, ana)]);

      expect(outcomes.toSorted()).toEqual(
        [
          RequestOutcome.REQUEST_OUTCOME_SENT,
          RequestOutcome.REQUEST_OUTCOME_BECAME_FRIENDS,
        ].toSorted(),
      );
      const created = (await amigos.announced()).filter((event) => event?.$case === 'created');
      expect(created).toHaveLength(1);
    }
  });

  test(`nobody passes ${MAX_FRIENDS} friends, however many accept at once`, async () => {
    const [popular] = await people(1);
    await fillFriends(popular, MAX_FRIENDS - 2);
    const askers = await people(6);
    for (const asker of askers) await ask(popular, asker);

    const outcomes = await Promise.all(askers.map((asker) => answer(asker, popular, true)));

    expect(
      outcomes.filter((outcome) => outcome === AnswerOutcome.ANSWER_OUTCOME_FRIENDS),
    ).toHaveLength(2);
    expect((await amigos.friendsBox({ ownerId: popular })).total).toBe(MAX_FRIENDS);
    expect(await ask(popular, (await people(1))[0])).toBe(
      RequestOutcome.REQUEST_OUTCOME_TOO_MANY_FRIENDS,
    );
  });

  test(`nobody passes ${MAX_GROUPS} groups`, async () => {
    const [ana] = await people(1);
    const tries = Array.from({ length: MAX_GROUPS + 10 }, (_, index) =>
      createGroup(ana, `grupo ${index}`),
    );
    const outcomes = await Promise.all(tries);

    const made = outcomes.filter(({ outcome }) => outcome?.$case === 'group');
    expect(made).toHaveLength(MAX_GROUPS - STARTER_GROUPS);
    expect((await amigos.listGroups({ ownerId: ana })).groups).toHaveLength(MAX_GROUPS);
  });

  test('an address gets one invitation a week, whoever sends it, and nobody is told', async () => {
    const [ana, bia] = await people(2);
    const email = `semana${ana}@example.com`;

    const sent = await Promise.all([ana, bia, ana].map((userId) => invite(userId, [email])));

    expect(sent).toEqual([1, 1, 1]);
    expect(await amigos.announced()).toHaveLength(1);
  });

  test('"ana+1@" and "ana+2@" are one mailbox: one invitation a week', async () => {
    const [ana] = await people(1);
    const address = (tag: string) => `caixa${ana}${tag}@example.com`;

    for (const tag of ['', '+1']) expect(await invite(ana, [address(tag)])).toBe(1);
    expect(await invite(ana, [address('+2'), address('+3')])).toBe(2);
    expect(await amigos.announced()).toHaveLength(1);
    await expect(invite(ana, [address('x'.repeat(300))])).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });

  test(`at most ${REQUESTS_PER_DAY} requests a day, even all at once`, async () => {
    const [ana] = await people(1);
    const others = Array.from({ length: REQUESTS_PER_DAY + 5 }, (_, n) => String(880_000 + n));
    const outcomes = await Promise.all(others.map((other) => ask(ana, other)));

    const sent = outcomes.filter((outcome) => outcome === RequestOutcome.REQUEST_OUTCOME_SENT);
    expect(sent).toHaveLength(REQUESTS_PER_DAY);
    expect(outcomes).toContain(RequestOutcome.REQUEST_OUTCOME_TOO_MANY_TODAY);
  });

  test('a group made before the news of the profile leaves room for the five of 2008', async () => {
    const early = '777777';
    expect((await createGroup(early, 'cedo')).outcome?.$case).toBe('group');
    await amigos.name(early, 'Edu', 'Cedo', true);

    const { groups } = await amigos.listGroups({ ownerId: early });
    expect(groups.map((group) => group.starter)).toEqual([
      StarterGroup.STARTER_GROUP_BEST_FRIENDS,
      StarterGroup.STARTER_GROUP_FAMILY,
      StarterGroup.STARTER_GROUP_FRIENDS,
      StarterGroup.STARTER_GROUP_SCHOOL,
      StarterGroup.STARTER_GROUP_WORK,
      StarterGroup.STARTER_GROUP_UNSPECIFIED,
    ]);
  });

  test(`at most ${INVITATIONS_PER_DAY} invitations a day`, async () => {
    const [ana] = await people(1);
    const sent = await Promise.all(
      Array.from({ length: INVITATIONS_PER_DAY + 10 }, (_, index) =>
        invite(ana, [`amigo${index}@example.com`]),
      ),
    );

    expect(sent.filter((each) => each === 1)).toHaveLength(INVITATIONS_PER_DAY);
    expect(await amigos.announced()).toHaveLength(INVITATIONS_PER_DAY);
  });

  test('several invitations at once carry the message, and only what is left of the day goes', async () => {
    const [ana] = await people(1);
    const addresses = Array.from(
      { length: INVITATIONS_PER_DAY },
      (_, n) => `turma${ana}.${n}@a.org`,
    );

    expect(await invite(ana, addresses.slice(0, 15), ' vem pro orkult! ')).toBe(15);
    const announced = await amigos.announced();
    expect(announced).toHaveLength(15);
    expect(announced[0]).toMatchObject({
      $case: 'invited',
      value: { fromUserId: ana, message: 'vem pro orkult!' },
    });
    expect(
      await invite(
        ana,
        addresses.map((each) => `b${each}`),
      ),
    ).toBe(INVITATIONS_PER_DAY - 15);
    // The same address twice is one invitation, and one more than a day has is refused whole.
    const [bia] = await people(1);
    expect(await invite(bia, ['Duas@a.org', 'duas@a.org'])).toBe(1);
    await expect(invite(bia, [...addresses, 'mais@a.org'])).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });

  test('a friend put in a group while the friendship ends is not left there', async () => {
    const [ana, bia] = await people(2);
    await befriend(ana, bia);
    const groupId = (await amigos.listGroups({ ownerId: ana })).groups[0]?.groupId ?? '';

    await Promise.all([
      amigos.setFriendGroups({ ownerId: ana, friendId: bia, groupIds: [groupId] }),
      amigos.removeFriend({ userId: bia, friendId: ana }),
    ]);

    expect((await amigos.listGroups({ ownerId: ana })).groups[0]?.members).toBe(0);
  });
});

describe('the relation kept in Redis', () => {
  test('every change is seen at once', async () => {
    const [ana, bia] = await people(2);
    const relation = () => amigos.getRelation({ viewerId: ana, ownerId: bia });
    expect((await relation()).relation).toBe(Relation.RELATION_NONE);

    await befriend(ana, bia);
    expect((await relation()).relation).toBe(Relation.RELATION_FRIEND);
    await amigos.ignore({ userId: bia, ignoredId: ana });
    expect((await relation()).ownerIgnoresViewer).toBe(true);
  });

  test('a friend in common who leaves changes the relation of the other two', async () => {
    const [ana, bia, caio] = await people(3);
    await befriend(ana, bia);
    await befriend(bia, caio);
    expect((await amigos.getRelation({ viewerId: ana, ownerId: caio })).relation).toBe(
      Relation.RELATION_FRIEND_OF_FRIEND,
    );

    await amigos.deleteAccount(bia);

    await vi.waitFor(async () =>
      expect((await amigos.getRelation({ viewerId: ana, ownerId: caio })).relation).toBe(
        Relation.RELATION_NONE,
      ),
    );
  });
});

describe('leaving Orkult', () => {
  test('an account deleted while its request is accepted leaves no friendship behind', async () => {
    for (let round = 0; round < 5; round += 1) {
      const [ana, bia] = await people(2);
      await ask(ana, bia);

      await Promise.all([answer(bia, ana, true), amigos.deleteAccount(ana)]);

      await vi.waitFor(async () => {
        const { rowCount } = await amigos.database.query(
          'SELECT FROM erased_users WHERE user_id = $1',
          [ana],
        );
        expect(rowCount).toBe(1);
      });
      expect((await amigos.friendsBox({ ownerId: bia })).total).toBe(0);
    }
  });

  test('a request to someone who left is not kept', async () => {
    const [ana, bia] = await people(2);
    await amigos.deleteAccount(bia);
    await vi.waitFor(async () => {
      const { rowCount } = await amigos.database.query(
        'SELECT FROM erased_users WHERE user_id = $1',
        [bia],
      );
      expect(rowCount).toBe(1);
    });

    expect(await ask(ana, bia)).toBe(RequestOutcome.REQUEST_OUTCOME_SENT);
    // Nor can a page left open write anything of theirs.
    await expect(createGroup(bia, 'tarde demais')).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
    expect(await invite(bia, ['x@example.com'])).toBe(0);
    const { rowCount } = await amigos.database.query(
      'SELECT FROM requests WHERE to_id = $1 UNION ALL SELECT FROM people WHERE user_id = $1',
      [bia],
    );
    expect(rowCount).toBe(0);
  });

  test('everything about the person goes, and a late name does not bring them back', async () => {
    const [ana, bia] = await people(2);
    await befriend(ana, bia);
    await amigos.ignore({ userId: ana, ignoredId: bia });
    await amigos.setBookmark({ userId: ana, bookmarkedId: bia, on: true });

    await amigos.deleteAccount(ana);
    await vi.waitFor(async () => expect((await amigos.friendsBox({ ownerId: bia })).total).toBe(0));
    await amigos.name(bia, 'Bia', 'Depois');
    await amigos.deleteAccount(ana);

    for (const table of ['people', 'groups', 'ignores', 'bookmarks']) {
      const column = table === 'people' ? 'user_id' : table === 'groups' ? 'owner_id' : 'user_id';
      const { rowCount } = await amigos.database.query(
        `SELECT FROM ${table} WHERE ${column} = $1`,
        [ana],
      );
      expect(rowCount, table).toBe(0);
    }
  });
});

type People<Count extends number, Ids extends string[] = []> = Ids['length'] extends Count
  ? Ids
  : People<Count, [...Ids, string]>;

/** As many new people as asked, each one with a profile. */
async function people<Count extends number>(count: Count): Promise<People<Count>> {
  return (await Promise.all(
    Array.from({ length: count }, () => amigos.newPerson()),
  )) as People<Count>;
}

async function ask(fromUserId: string, toUserId: string, message = ''): Promise<RequestOutcome> {
  const request = { fromUserId, toUserId, message, knowsEmail: false };
  return (await amigos.requestFriendship(request)).outcome;
}

async function answer(
  userId: string,
  fromUserId: string,
  accept: boolean,
  groupIds: string[] = [],
): Promise<AnswerOutcome> {
  return (await amigos.answerRequest({ userId, fromUserId, accept, groupIds })).outcome;
}

async function befriend(a: string, b: string): Promise<void> {
  await ask(a, b);
  expect(await answer(b, a, true)).toBe(AnswerOutcome.ANSWER_OUTCOME_FRIENDS);
}

async function invite(userId: string, emails: string[], message = ''): Promise<number> {
  return (await amigos.invite({ userId, emails, language: 'pt-BR', message })).sent;
}

function createGroup(ownerId: string, name: string) {
  return amigos.createGroup({ ownerId, name });
}

/** Friends made straight in the database, which would take too long one by one. */
async function fillFriends(userId: string, count: number): Promise<void> {
  await amigos.database.query(
    `INSERT INTO friendships (user_id, friend_id)
     SELECT a, b FROM generate_series(900000, 900000 + $2 - 1) AS other,
       LATERAL (VALUES ($1::bigint, other::bigint), (other::bigint, $1::bigint)) AS pair (a, b)`,
    [userId, count],
  );
}
