import {
  Access,
  ContentDenial,
  ContentPrivacy,
  InviteDenial,
  JoinOutcome,
  RelatedDenial,
  Role,
  RoleDenial,
  Standing,
  type TopicWithPosts,
  VoteOutcome,
} from '@orkult/contracts/communities';
import { MAX_CO_OWNERS, MAX_RELATED } from '@orkult/contracts/community-rules';
import { ContentKind } from '@orkult/contracts/reports';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import {
  answers,
  draft,
  photo,
  poll,
  startCommunities,
  type TestCommunities,
} from './support/communities.js';

let testCommunities: TestCommunities;

beforeAll(async () => {
  testCommunities = await startCommunities();
}, 240_000);

afterAll(async () => {
  await testCommunities?.stop();
});

beforeEach(async () => {
  await testCommunities.forgetFlood();
});

const HOUR_MS = 60 * 60 * 1_000;
const NOBODY = '987654321';

async function standing(communityId: string, viewerId: string) {
  return (await testCommunities.getCommunity({ communityId, viewerId })).standing;
}

/** Ana's community, with this many people in it. */
async function community(count: number, changes: Parameters<typeof draft>[0] = {}) {
  const ana = testCommunities.newPerson();
  const communityId = await testCommunities.newCommunity(ana, changes);
  const people = await testCommunities.members(communityId, count);
  return { ana, communityId, people };
}

function give(viewerId: string, communityId: string, memberId: string, role: Role) {
  return testCommunities.setRole({ viewerId, communityId, memberId, role });
}

async function topicAs(topicId: string, viewerId: string): Promise<TopicWithPosts | undefined> {
  const { outcome } = await testCommunities.getTopic({ topicId, viewerId, cursor: undefined });
  return outcome?.$case === 'topic' ? outcome.value : undefined;
}

describe('removing and banning', () => {
  test('someone removed may come back; someone banned may not, until unbanned', async () => {
    const { ana, communityId, people } = await community(1);
    const [bia] = people as [string];
    const about = { communityId, viewerId: ana, memberId: bia };

    expect((await testCommunities.removeMember(about)).done).toBe(true);
    expect((await testCommunities.removeMember(about)).done).toBe(false);
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_OUTSIDE);
    expect((await testCommunities.join({ userId: bia, communityId })).outcome).toBe(
      JoinOutcome.JOIN_OUTCOME_JOINED,
    );

    expect((await testCommunities.banMember(about)).done).toBe(true);
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_BANNED);
    expect((await testCommunities.join({ userId: bia, communityId })).outcome).toBe(
      JoinOutcome.JOIN_OUTCOME_BANNED,
    );
    expect(await testCommunities.listBanned({ communityId, viewerId: ana, page: 1 })).toEqual({
      userIds: [bia],
      total: 1,
    });
    expect((await testCommunities.listBanned({ communityId, viewerId: bia, page: 1 })).total).toBe(
      0,
    );

    expect((await testCommunities.unbanMember(about)).done).toBe(true);
    expect((await testCommunities.join({ userId: bia, communityId })).outcome).toBe(
      JoinOutcome.JOIN_OUTCOME_JOINED,
    );
    const seen = await testCommunities.getCommunity({ communityId, viewerId: ana });
    expect(seen.community?.memberCount).toBe(2);
  });

  test('banned while asking to join again and again: never a member, and counted right', async () => {
    const { ana, communityId, people } = await community(1);
    const [bia] = people as [string];
    await Promise.all([
      testCommunities.banMember({ communityId, viewerId: ana, memberId: bia }),
      ...Array.from({ length: 4 }, () => testCommunities.join({ userId: bia, communityId })),
      testCommunities.leave({ userId: bia, communityId }),
      testCommunities.join({ userId: bia, communityId }),
    ]);
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_BANNED);
    const seen = await testCommunities.getCommunity({ communityId, viewerId: ana });
    expect(seen.community?.memberCount).toBe(1);
  });

  test('a ban takes the request to join away', async () => {
    const { ana, communityId } = await community(0, { access: Access.ACCESS_MODERATED });
    const bia = testCommunities.newPerson();
    await testCommunities.join({ userId: bia, communityId });
    await testCommunities.banMember({ communityId, viewerId: ana, memberId: bia });
    const accepted = await testCommunities.answerJoinRequests({
      communityId,
      viewerId: ana,
      userIds: [bia],
      accept: true,
    });
    expect(accepted.answered).toBe(0);
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_BANNED);
  });

  test('nobody acts on themselves, on their equals or on those above', async () => {
    const { ana, communityId, people } = await community(5);
    const [co, mod, otherMod, bia, caio] = people as [string, string, string, string, string];
    await give(ana, communityId, co, Role.ROLE_CO_OWNER);
    await give(ana, communityId, mod, Role.ROLE_MODERATOR);
    await give(co, communityId, otherMod, Role.ROLE_MODERATOR);

    const refused: [string, string][] = [
      [bia, caio],
      [bia, ana],
      [mod, otherMod],
      [mod, mod],
      [mod, co],
      [mod, ana],
      [co, ana],
      [co, co],
      [ana, ana],
      [NOBODY, bia],
    ];
    for (const [viewerId, memberId] of refused) {
      const about = { communityId, viewerId, memberId };
      for (const act of ['removeMember', 'banMember', 'deletePostsBy'] as const) {
        expect((await testCommunities[act](about)).done, `${act} ${viewerId} ${memberId}`).toBe(
          false,
        );
      }
    }
    // A moderator removes and bans; only owners sweep someone's posts away.
    const byMod = { communityId, viewerId: mod, memberId: bia };
    expect((await testCommunities.getMember(byMod)).powers).toEqual({
      handOver: false,
      setModerator: false,
      setCoOwner: false,
      remove: true,
      ban: true,
      deletePosts: false,
    });
    expect((await testCommunities.deletePostsBy(byMod)).done).toBe(false);
    expect((await testCommunities.removeMember(byMod)).done).toBe(true);
    expect(
      (await testCommunities.removeMember({ ...byMod, viewerId: co, memberId: mod })).done,
    ).toBe(true);
  });
});

describe('co-owners', () => {
  test('two at most, however many are named at once; they do what the owner does, but for the community itself', async () => {
    const { ana, communityId, people } = await community(4);
    const named = await Promise.all(
      people.map((memberId) => give(ana, communityId, memberId, Role.ROLE_CO_OWNER)),
    );
    expect(named.filter(({ outcome }) => outcome?.$case === 'done')).toHaveLength(MAX_CO_OWNERS);
    expect(named.find(({ outcome }) => outcome?.$case === 'denial')?.outcome?.value).toBe(
      RoleDenial.ROLE_DENIAL_TOO_MANY_CO_OWNERS,
    );
    const seen = await testCommunities.getCommunity({ communityId, viewerId: ana });
    const [co, otherCo] = (seen.community?.coOwnerIds ?? []) as [string, string];
    const member = people.find((id) => id !== co && id !== otherCo) as string;
    expect(await standing(communityId, co)).toBe(Standing.STANDING_CO_OWNER);

    const edited = await testCommunities.editCommunity({
      ownerId: co,
      communityId,
      draft: draft({ name: 'Do segundo dono' }),
    });
    expect(edited.outcome?.$case).toBe('edited');
    expect((await give(co, communityId, member, Role.ROLE_MODERATOR)).outcome?.$case).toBe('done');
    expect((await give(co, communityId, member, Role.ROLE_CO_OWNER)).outcome?.$case).toBe('denial');
    expect((await give(co, communityId, otherCo, Role.ROLE_MEMBER)).outcome?.$case).toBe('denial');
    expect((await give(co, communityId, ana, Role.ROLE_MEMBER)).outcome?.$case).toBe('denial');
    expect((await testCommunities.deleteCommunity({ ownerId: co, communityId })).deleted).toBe(
      false,
    );
    const offered = await testCommunities.offerOwnership({
      ownerId: co,
      communityId,
      toId: member,
    });
    expect(offered.outcome?.$case).toBe('denial');
  });

  test('when the owner leaves Orkult, the first of them owns it', async () => {
    const { ana, communityId, people } = await community(2);
    const [bia, caio] = people as [string, string];
    await give(ana, communityId, caio, Role.ROLE_CO_OWNER);
    await give(ana, communityId, bia, Role.ROLE_CO_OWNER);
    await testCommunities.erase(ana);
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_OWNER);
    expect(await standing(communityId, caio)).toBe(Standing.STANDING_CO_OWNER);
  });
});

describe('requests to join', () => {
  test('all answered at once, fifteen on a page; two moderators at the same time count each once', async () => {
    const { ana, communityId } = await community(0, { access: Access.ACCESS_MODERATED });
    const asking = Array.from({ length: 17 }, () => testCommunities.newPerson());
    for (const userId of asking) await testCommunities.join({ userId, communityId });
    const { requests, total } = await testCommunities.listJoinRequests({
      communityId,
      viewerId: ana,
    });
    expect([requests.length, total]).toEqual([15, 17]);
    const userIds = requests.map(({ userId }) => userId);
    const answered = await Promise.all(
      [userIds, userIds.toReversed(), userIds].map((ids) =>
        testCommunities.answerJoinRequests({
          communityId,
          viewerId: ana,
          userIds: ids,
          accept: true,
        }),
      ),
    );
    expect(answered.reduce((sum, each) => sum + each.answered, 0)).toBe(15);
    const seen = await testCommunities.getCommunity({ communityId, viewerId: ana });
    expect(seen.community?.memberCount).toBe(16);
    expect((await testCommunities.listJoinRequests({ communityId, viewerId: ana })).total).toBe(2);
  });
});

describe('inviting friends', () => {
  test('only friends, and none who is in or was banned', async () => {
    const { ana, communityId, people } = await community(2);
    const [bia, inside] = people as [string, string];
    const [friend, banned, stranger] = [
      testCommunities.newPerson(),
      testCommunities.newPerson(),
      testCommunities.newPerson(),
    ];
    for (const id of [inside, friend, banned]) testCommunities.befriend(bia, id);
    await testCommunities.banMember({ communityId, viewerId: ana, memberId: banned });
    await testCommunities.invitations();

    // The form shows who is outside, and says nothing of the ban.
    const outside = async (inviterId: string) =>
      (
        await testCommunities.listOutside({
          communityId,
          inviterId,
          friendIds: [inside, friend, banned],
        })
      ).userIds;
    expect((await outside(bia)).toSorted()).toEqual([friend, banned].toSorted());
    expect(await outside(friend)).toEqual([]);

    const invite = (inviterId: string) =>
      testCommunities.inviteFriends({
        communityId,
        inviterId,
        friendIds: [inside, friend, friend, banned, stranger],
      });
    // The banned counts, or the number would tell; only the other is told.
    expect((await invite(bia)).outcome).toEqual({ $case: 'invited', value: 2 });
    expect(await testCommunities.invitations()).toEqual([
      { communityId, communityName: draft().name, inviterId: bia, userIds: [friend] },
    ]);
    expect((await invite(friend)).outcome).toEqual({
      $case: 'denial',
      value: InviteDenial.INVITE_DENIAL_NOT_MEMBER,
    });
  });
});

describe('posts without a name', () => {
  test('nobody learns whose they are, not even the owner; their author still deletes them', async () => {
    const { ana, communityId, people } = await community(2);
    const [bia, caio] = people as [string, string];
    const started = await testCommunities.newTopic(communityId, bia, 'Um segredo', true);
    expect(JSON.stringify(started)).not.toContain(`"${bia}"`);
    await testCommunities.reply(started.id, caio, 'com nome');
    await testCommunities.reply(started.id, bia, 'de novo sem nome', true);

    for (const viewerId of [ana, caio, NOBODY]) {
      const seen = await topicAs(started.id, viewerId);
      expect(seen?.posts.map(({ authorId }) => authorId)).toEqual(['', caio, '']);
      expect(seen?.topic).toMatchObject({ authorId: '', lastAuthorId: '', lastAnonymous: true });
      const listed = await testCommunities.listTopics({ communityId, viewerId, page: 1, limit: 0 });
      expect(JSON.stringify([seen, listed])).not.toContain(`"${bia}"`);
    }
    const mine = await topicAs(started.id, bia);
    // The first post goes only with the whole topic.
    expect(mine?.mayDelete).toBe(true);
    expect(mine?.posts.map(({ mayDelete }) => mayDelete)).toEqual([false, false, true]);
  });

  test('where the owner refuses them, none is written, and those of before stay', async () => {
    const { ana, communityId, people } = await community(1);
    const [bia] = people as [string];
    const topic = await testCommunities.newTopic(communityId, bia, 'Antes', true);
    await testCommunities.editCommunity({
      ownerId: ana,
      communityId,
      draft: draft({ anonymousPosts: false }),
    });
    const refused = { $case: 'denial', value: ContentDenial.CONTENT_DENIAL_NOT_ANONYMOUS };
    expect((await testCommunities.reply(topic.id, bia, 'oi', true)).outcome).toEqual(refused);
    expect((await testCommunities.reply(topic.id, bia, 'oi')).outcome?.$case).toBe('posted');
    expect((await topicAs(topic.id, ana))?.posts[0]?.authorId).toBe('');
  });

  test('all deleted at once by the owner: what has a name stays, even where the topic had none', async () => {
    const { ana, communityId, people } = await community(1);
    const [bia] = people as [string];
    const mixed = await testCommunities.newTopic(communityId, bia, 'Misto', true);
    await testCommunities.reply(mixed.id, bia, 'com nome');
    const alone = await testCommunities.newTopic(communityId, bia, 'Só anônimo', true);
    const named = await testCommunities.newTopic(communityId, bia, 'Com nome');

    expect((await testCommunities.deleteAnonymousPosts({ ownerId: bia, communityId })).done).toBe(
      false,
    );
    expect((await testCommunities.deleteAnonymousPosts({ ownerId: ana, communityId })).done).toBe(
      true,
    );
    const left = await topicAs(mixed.id, ana);
    expect(left?.posts.map(({ html }) => html)).toEqual(['com nome']);
    expect(left?.topic?.postCount).toBe(1);
    expect(await topicAs(alone.id, ana)).toBeUndefined();
    expect(await topicAs(named.id, ana)).toBeDefined();
    // The cleanup does it again, and crosses it out.
    await testCommunities.cleanUp();
    expect((await testCommunities.database.query('SELECT FROM sweeps')).rowCount).toBe(0);
  });
});

describe('all the posts of someone', () => {
  test('go from this community only, but for those without a name', async () => {
    const { ana, communityId, people } = await community(1);
    const [bia] = people as [string];
    const elsewhere = await testCommunities.newCommunity(bia);
    const theirs = await testCommunities.newTopic(communityId, bia, 'Só da Bia');
    const anas = await testCommunities.newTopic(communityId, ana, 'Da Ana');
    await testCommunities.reply(anas.id, bia, 'da bia');
    await testCommunities.reply(anas.id, bia, 'escondida', true);
    const kept = await testCommunities.newTopic(elsewhere, bia, 'Em outra');

    const spammed = await testCommunities.newTopic(communityId, ana, 'Com spam');
    await testCommunities.reply(spammed.id, bia, 'compre');
    await testCommunities.reply(spammed.id, bia, 'compre mais');

    // Asked many times at once, it is one sweep.
    const asked = { communityId, viewerId: ana, memberId: bia };
    const done = await Promise.all([1, 2, 3].map(() => testCommunities.deletePostsBy(asked)));
    expect(done.map((each) => each.done)).toEqual([true, true, true]);
    const { rows } = await testCommunities.database.query(
      'SELECT FROM sweeps WHERE community_id = $1',
      [communityId],
    );
    expect(rows).toHaveLength(1);
    await testCommunities.cleanUp();
    // Whoever posted last is now whoever is left.
    expect((await topicAs(spammed.id, ana))?.topic).toMatchObject({
      postCount: 1,
      lastAuthorId: ana,
      lastPostAt: spammed.lastPostAt,
    });
    expect(await topicAs(theirs.id, ana)).toBeUndefined();
    expect((await topicAs(anas.id, ana))?.posts.map(({ html }) => html)).toEqual([
      'O de Minas, claro.',
      'escondida',
    ]);
    expect(await topicAs(kept.id, bia)).toBeDefined();
  });
});

describe('HTML in the forum and events', () => {
  test('only its harmless part, only where the owner lets it', async () => {
    const { ana, communityId } = await community(0);
    const topic = await testCommunities.newTopic(communityId, ana);
    await testCommunities.reply(topic.id, ana, '<b>forte</b><script>alert(1)</script>');
    const last = async () => (await topicAs(topic.id, ana))?.posts.at(-1)?.html;
    expect(await last()).toContain('&lt;b&gt;');
    await testCommunities.editCommunity({
      ownerId: ana,
      communityId,
      draft: draft({ htmlFormatting: true }),
    });
    expect(await last()).toContain('<b>forte</b>');
    expect(await last()).not.toContain('<script');
    const { html } = await testCommunities.previewEvent({
      communityId,
      viewerId: ana,
      description: '<i>festa</i><img src=x onerror=alert(1)>',
    });
    expect(html).toContain('<i>festa</i>');
    expect(html).not.toContain('onerror');
  });
});

describe('related communities', () => {
  test('the most members in common for their size; the owner’s choices stay', async () => {
    const { ana, communityId, people } = await community(6);
    const [bia] = people as [string];
    const other = testCommunities.newPerson();
    // Small with three in common, large with three in common, and one with a single one.
    const [small, large, single] = await Promise.all([
      testCommunities.newCommunity(other, { name: 'Pequena' }),
      testCommunities.newCommunity(other, { name: 'Grande' }),
      testCommunities.newCommunity(other, { name: 'De um só' }),
    ]);
    for (const userId of people.slice(0, 3)) {
      await testCommunities.join({ userId, communityId: small as string });
      await testCommunities.join({ userId, communityId: large as string });
    }
    await testCommunities.join({ userId: bia, communityId: single as string });
    await testCommunities.members(large as string, 8);

    const related = async () =>
      (await testCommunities.listRelated({ communityId })).communities.map(({ id }) => id);
    const change = (relatedId: string, ownerId = ana) => ({ ownerId, communityId, relatedId });
    await testCommunities.findRelated();
    expect(await related()).toEqual([small, large]);

    expect((await testCommunities.removeRelated(change(small as string, bia))).removed).toBe(false);
    expect((await testCommunities.removeRelated(change(small as string))).removed).toBe(true);
    expect((await testCommunities.addRelated(change(single as string, bia))).outcome).toEqual({
      $case: 'denial',
      value: RelatedDenial.RELATED_DENIAL_NOT_OWNER,
    });
    expect((await testCommunities.addRelated(change(single as string))).outcome?.$case).toBe(
      'added',
    );
    expect((await testCommunities.addRelated(change(NOBODY))).outcome?.$case).toBe('denial');
    await testCommunities.findRelated();
    expect(await related()).toEqual([single, large]);

    // Taking away one they added gives its place back, and touches no other.
    expect((await testCommunities.removeRelated(change(single as string))).removed).toBe(true);
    expect(await related()).toEqual([large]);
    const { rows } = await testCommunities.database.query(
      'SELECT related_id::text AS id FROM related_communities WHERE community_id = $1 AND choice = $2',
      [communityId, 'removed'],
    );
    expect(rows).toEqual([{ id: small }]);
  });

  test('nine at most, however many are added at once', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const others = await Promise.all(
      Array.from({ length: MAX_RELATED + 2 }, () => testCommunities.newCommunity(ana)),
    );
    const added = await Promise.all(
      others.map((relatedId) =>
        testCommunities.addRelated({ ownerId: ana, communityId, relatedId }),
      ),
    );
    expect(added.filter(({ outcome }) => outcome?.$case === 'added')).toHaveLength(MAX_RELATED);
    expect((await testCommunities.listRelated({ communityId })).communities).toHaveLength(
      MAX_RELATED,
    );
  });
});

describe('polls as in 2008', () => {
  const vote = (pollId: string, voterId: string, options: number[], visible = false) =>
    testCommunities.vote({ pollId, voterId, options, visible }).then(({ outcome }) => outcome);
  const view = async (pollId: string, viewerId: string) => {
    const { outcome } = await testCommunities.getPoll({ pollId, viewerId });
    if (outcome?.$case !== 'poll') throw new Error('no poll');
    return outcome.value;
  };

  test('several answers count one voter; one answer only, where the poll says so', async () => {
    const { communityId, people } = await community(2);
    const [bia, caio] = people as [string, string];
    const many = await testCommunities.newPoll(communityId, bia, {
      multiple: true,
      options: answers('a', 'b', 'c'),
    });
    expect(await vote(many.id, bia, [0, 2, 2])).toBe(VoteOutcome.VOTE_OUTCOME_COUNTED);
    expect(await vote(many.id, caio, [0])).toBe(VoteOutcome.VOTE_OUTCOME_COUNTED);
    const seen = (await view(many.id, bia)).poll;
    expect(seen?.options.map(({ votes }) => votes)).toEqual([2, 0, 1]);
    expect(seen).toMatchObject({ totalVotes: 2, voted: [0, 2] });

    const one = await testCommunities.newPoll(communityId, bia);
    expect(await vote(one.id, bia, [0, 1])).toBe(VoteOutcome.VOTE_OUTCOME_NOT_FOUND);
    expect(await vote(one.id, bia, [])).toBe(VoteOutcome.VOTE_OUTCOME_NOT_FOUND);
    // What someone voted goes from the counts when they leave Orkult.
    await testCommunities.erase(caio);
    expect((await view(many.id, bia)).poll?.options.map(({ votes }) => votes)).toEqual([1, 0, 1]);
  });

  test('open to anyone: outsiders vote, but do not comment; the banned do neither', async () => {
    const { ana, communityId, people } = await community(1);
    const [bia] = people as [string];
    const outsider = testCommunities.newPerson();
    const { id: pollId } = await testCommunities.newPoll(communityId, ana, { openToAll: true });
    expect(await view(pollId, outsider)).toMatchObject({ mayVote: true, mayComment: false });
    expect(await vote(pollId, outsider, [1])).toBe(VoteOutcome.VOTE_OUTCOME_COUNTED);
    const comment = await testCommunities.commentPoll({ pollId, authorId: outsider, body: 'oi' });
    expect(comment.outcome?.$case).toBe('denial');
    await testCommunities.banMember({ communityId, viewerId: ana, memberId: bia });
    expect(await vote(pollId, bia, [1])).toBe(VoteOutcome.VOTE_OUTCOME_NOT_MEMBER);

    // Where only members see the content, open to anyone means anyone who sees it.
    await testCommunities.editCommunity({
      ownerId: ana,
      communityId,
      draft: draft({ content: ContentPrivacy.CONTENT_PRIVACY_MEMBERS }),
    });
    expect(await vote(pollId, testCommunities.newPerson(), [0])).toBe(
      VoteOutcome.VOTE_OUTCOME_NOT_MEMBER,
    );
  });

  test('a comment tells the vote only of whoever left it visible', async () => {
    const { ana, communityId, people } = await community(3);
    const [shown, hidden, silent] = people as [string, string, string];
    const { id: pollId } = await testCommunities.newPoll(communityId, ana);
    await vote(pollId, shown, [1], true);
    await vote(pollId, hidden, [0]);
    for (const authorId of [shown, hidden, silent]) {
      const { outcome } = await testCommunities.commentPoll({
        pollId,
        authorId,
        body: '<b>oi</b>',
      });
      expect(outcome?.$case).toBe('commented');
    }
    const { comments, total } = await testCommunities.listPollComments({
      pollId,
      viewerId: hidden,
      page: 1,
    });
    expect(total).toBe(3);
    expect(comments.map(({ authorId, voted, mayDelete }) => [authorId, voted, mayDelete])).toEqual([
      [silent, [], false],
      [hidden, [], true],
      [shown, [1], false],
    ]);
    expect(comments[0]?.html).not.toContain('<b>');
    const remove = (commentId: string, viewerId: string) =>
      testCommunities
        .deletePollComment({ pollId, commentId, viewerId })
        .then((each) => each.deleted);
    const [first, second] = comments.map(({ id }) => id) as [string, string, string];
    expect(await remove(first, shown)).toBe(false);
    expect(await remove(second, hidden)).toBe(true);
    expect(await remove(first, ana)).toBe(true);
  });

  test('images on the options, gone from the bucket with the poll; what is no image is refused', async () => {
    const { ana, communityId } = await community(0);
    const image = await photo();
    const created = await testCommunities.newPoll(communityId, ana, {
      description: 'escolha [b]um[/b]',
      options: [{ text: 'a', image }, ...answers('b')],
    });
    expect(created.descriptionHtml).toContain('<b>um</b>');
    expect(created.options[0]?.image).toBeDefined();
    expect(created.options[1]?.image).toBeUndefined();
    const { rows } = await testCommunities.database.query<{ image: string }>(
      'SELECT image FROM poll_options WHERE poll_id = $1 AND image IS NOT NULL',
      [created.id],
    );
    const waiting = () =>
      testCommunities.database
        .query(`SELECT FROM cleanups WHERE kind = 'photo' AND target = $1`, [rows[0]?.image])
        .then(({ rowCount }) => rowCount);
    expect(await waiting()).toBe(0);
    expect((await testCommunities.deletePoll({ pollId: created.id, viewerId: ana })).deleted).toBe(
      true,
    );
    expect(await waiting()).toBe(1);

    const bad = await testCommunities.createPoll({
      ...poll(communityId, ana),
      options: [{ text: 'a', image: Buffer.from('not an image') }, ...answers('b')],
    });
    expect(bad.outcome).toEqual({
      $case: 'denial',
      value: ContentDenial.CONTENT_DENIAL_BAD_IMAGE,
    });
  });
});

describe('events of a community', () => {
  test('only their author edits them; owners and moderators delete them', async () => {
    const { ana, communityId, people } = await community(2);
    const [bia, caio] = people as [string, string];
    const fields = {
      title: 'Encontro',
      description: 'na praça',
      place: 'BH',
      startsAt: Date.now() + HOUR_MS,
    };
    const { outcome } = await testCommunities.createEvent({
      communityId,
      authorId: bia,
      ...fields,
    });
    if (outcome?.$case !== 'created') throw new Error('no event');
    const eventId = outcome.value.id;
    const rights = async (viewerId: string) => {
      const seen = await testCommunities.getEvent({ eventId, viewerId });
      if (seen.outcome?.$case !== 'event') throw new Error('no event');
      return [seen.outcome.value.mayEdit, seen.outcome.value.mayDelete];
    };
    expect(await rights(bia)).toEqual([true, true]);
    expect(await rights(ana)).toEqual([false, true]);
    expect(await rights(caio)).toEqual([false, false]);
    const edit = (authorId: string) =>
      testCommunities.editEvent({ eventId, authorId, ...fields, title: 'Outro nome' });
    expect((await edit(ana)).outcome?.$case).toBe('denial');
    const edited = await edit(bia);
    expect(edited.outcome?.$case === 'edited' && edited.outcome.value.title).toBe('Outro nome');
    // Once out of the community, their event is no longer theirs to change.
    await testCommunities.leave({ userId: bia, communityId });
    expect((await edit(bia)).outcome?.$case).toBe('denial');
  });
});

describe('spam in a community', () => {
  test('from an owner or a moderator it goes at once, each kind of it, and only what is there', async () => {
    const { ana, communityId, people } = await community(2);
    const [mod, spammer] = people as [string, string];
    await give(ana, communityId, mod, Role.ROLE_MODERATOR);
    const topic = await testCommunities.newTopic(communityId, spammer, 'Ganhe dinheiro', true);
    const question = await testCommunities.newPoll(communityId, spammer);
    const { outcome } = await testCommunities.createEvent({
      communityId,
      authorId: spammer,
      title: 'Promoção',
      description: '',
      place: '',
      startsAt: Date.now() + HOUR_MS,
    });
    if (outcome?.$case !== 'created') throw new Error('no event');
    await testCommunities.reports();
    const kinds: [ContentKind, string][] = [
      [ContentKind.CONTENT_KIND_TOPIC, topic.id],
      [ContentKind.CONTENT_KIND_POLL, question.id],
      [ContentKind.CONTENT_KIND_COMMUNITY_EVENT, outcome.value.id],
    ];
    for (const [kind, id] of kinds) {
      const report = { reporterId: mod, kind, ids: [id] };
      expect(await testCommunities.reportSpam(report)).toEqual({ reported: 1, removed: 1 });
      expect(await testCommunities.reportSpam(report)).toEqual({ reported: 0, removed: 0 });
      expect(await testCommunities.reports()).toMatchObject([
        { content: { kind, id, authorId: spammer, placeId: communityId } },
      ]);
    }
  });
});
