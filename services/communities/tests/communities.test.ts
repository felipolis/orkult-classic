import { status } from '@grpc/grpc-js';
import {
  Access,
  ContentDenial,
  ContentPrivacy,
  DraftDenial,
  JoinOutcome,
  MembersMessageDenial,
  PhotoDenial,
  Role,
  RoleDenial,
  SectionMode,
  Standing,
  ValidateOutcome,
  ValidationDenial,
  VoteOutcome,
} from '@orkult/contracts/communities';
import {
  MAX_MEMBERSHIPS,
  MAX_MODERATORS,
  MEMBERS_MESSAGE_LIMIT,
  POSTS_PER_MINUTE,
  POSTS_PER_PAGE,
} from '@orkult/contracts/community-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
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

async function standing(communityId: string, viewerId: string) {
  return (await testCommunities.getCommunity({ communityId, viewerId })).standing;
}

describe('creating a community', () => {
  test('makes its creator the owner and first member', async () => {
    const ana = testCommunities.newPerson();
    const { outcome } = await testCommunities.createCommunity({
      ownerId: ana,
      draft: draft({ name: '  Eu adoro pão de queijo  ' }),
    });
    expect(outcome?.$case).toBe('created');
    if (outcome?.$case !== 'created') return;
    expect(outcome.value).toMatchObject({
      name: 'Eu adoro pão de queijo',
      ownerId: ana,
      memberCount: 1,
      category: 'food_drink_wine',
    });
    expect(outcome.value.id).toMatch(/^\d{19}$/);
    const page = await testCommunities.getCommunity({
      communityId: outcome.value.id,
      viewerId: ana,
    });
    expect(page.standing).toBe(Standing.STANDING_OWNER);
    expect(page.seesContent).toBe(true);
  });

  test('refuses what the form must have, and those without a profile', async () => {
    const ana = testCommunities.newPerson();
    const denial = async (changes: Parameters<typeof draft>[0], ownerId = ana) => {
      const { outcome } = await testCommunities.createCommunity({ ownerId, draft: draft(changes) });
      return outcome?.$case === 'denial' ? outcome.value : outcome?.$case;
    };
    expect(await denial({ name: '   ' })).toBe(DraftDenial.DRAFT_DENIAL_NO_NAME);
    expect(await denial({ description: '' })).toBe(DraftDenial.DRAFT_DENIAL_NO_DESCRIPTION);
    expect(await denial({ name: 'x'.repeat(71) })).toBe(DraftDenial.DRAFT_DENIAL_TOO_LONG);
    expect(await denial({ access: Access.ACCESS_VALIDATED, emailDomain: 'not a domain' })).toBe(
      DraftDenial.DRAFT_DENIAL_BAD_DOMAIN,
    );
    expect(await denial({}, '999999')).toBe(DraftDenial.DRAFT_DENIAL_NO_PROFILE);
  });

  test('refuses a category, language or country off the lists as malformed', async () => {
    const ana = testCommunities.newPerson();
    for (const changes of [{ category: 'cats' }, { language: 'klingon' }, { country: 'XX' }]) {
      await expect(
        testCommunities.createCommunity({ ownerId: ana, draft: draft(changes) }),
      ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
    }
  });

  test('keeps a validated community to its domain, written in lower case', async () => {
    const ana = testCommunities.newPerson();
    const { outcome } = await testCommunities.createCommunity({
      ownerId: ana,
      draft: draft({ access: Access.ACCESS_VALIDATED, emailDomain: '@Example.EDU' }),
    });
    expect(outcome?.$case === 'created' && outcome.value.emailDomain).toBe('example.edu');
  });

  test('only the owner edits it, and the sections follow the form', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = await testCommunities.members(communityId, 1);
    const changed = draft({
      name: 'Pão de queijo',
      sections: {
        forum: SectionMode.SECTION_MODE_LEFT_ONLY,
        polls: SectionMode.SECTION_MODE_OFF,
        events: SectionMode.SECTION_MODE_SHOWN,
      },
      news: true,
    });
    const byBia = await testCommunities.editCommunity({
      ownerId: bia as string,
      communityId,
      draft: changed,
    });
    expect(byBia.outcome).toEqual({ $case: 'denial', value: DraftDenial.DRAFT_DENIAL_NOT_OWNER });
    const byAna = await testCommunities.editCommunity({
      ownerId: ana,
      communityId,
      draft: changed,
    });
    expect(byAna.outcome?.$case === 'edited' && byAna.outcome.value).toMatchObject({
      name: 'Pão de queijo',
      news: true,
      sections: { forum: SectionMode.SECTION_MODE_LEFT_ONLY, polls: SectionMode.SECTION_MODE_OFF },
    });
  });

  test('a photo is the owner’s to set and take away; the old one goes with the cleanup', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = await testCommunities.members(communityId, 1);
    const image = await photo();
    const byBia = await testCommunities.setPhoto({ ownerId: bia as string, communityId, image });
    expect(byBia.outcome).toEqual({ $case: 'denial', value: PhotoDenial.PHOTO_DENIAL_NOT_OWNER });
    const notAPhoto = await testCommunities.setPhoto({
      ownerId: ana,
      communityId,
      image: Buffer.from('hello'),
    });
    expect(notAPhoto.outcome).toEqual({
      $case: 'denial',
      value: PhotoDenial.PHOTO_DENIAL_NOT_A_PHOTO,
    });

    const first = await testCommunities.setPhoto({ ownerId: ana, communityId, image });
    const second = await testCommunities.setPhoto({ ownerId: ana, communityId, image });
    if (first.outcome?.$case !== 'photo' || second.outcome?.$case !== 'photo') {
      throw new Error('no photo');
    }
    const at = (path: string) => fetch(`${testCommunities.files.url}${path}`);
    expect((await at(second.outcome.value.small)).status).toBe(200);
    await testCommunities.cleanUp();
    expect((await at(first.outcome.value.large)).status).toBe(404);
    expect((await at(second.outcome.value.large)).status).toBe(200);

    const removed = await testCommunities.setPhoto({
      ownerId: ana,
      communityId,
      image: Buffer.alloc(0),
    });
    expect(removed.outcome).toEqual({ $case: 'removed', value: true });
    const { community } = await testCommunities.getCommunity({ communityId, viewerId: ana });
    expect(community?.photo).toBeUndefined();
  });

  test('the owner deletes it, and with it what its members wrote', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = await testCommunities.members(communityId, 1);
    const topic = await testCommunities.newTopic(communityId, bia as string);
    expect(
      (await testCommunities.deleteCommunity({ ownerId: bia as string, communityId })).deleted,
    ).toBe(false);
    expect((await testCommunities.deleteCommunity({ ownerId: ana, communityId })).deleted).toBe(
      true,
    );
    expect((await testCommunities.getCommunity({ communityId, viewerId: ana })).community).toBe(
      undefined,
    );
    const { outcome } = await testCommunities.getTopic({
      topicId: topic.id,
      viewerId: ana,
      cursor: undefined,
    });
    expect(outcome).toEqual({ $case: 'denial', value: ContentDenial.CONTENT_DENIAL_NOT_FOUND });
    await testCommunities.cleanUp();
    const { rowCount } = await testCommunities.database.query('SELECT FROM cleanups');
    expect(rowCount).toBe(0);
  });
});

test('someone not signed in reads what a community says of itself', async () => {
  const ana = testCommunities.newPerson();
  const communityId = await testCommunities.newCommunity(ana);
  const seen = await testCommunities.getCommunity({ communityId });
  expect(seen.community).toMatchObject({ id: communityId, memberCount: 1 });
  expect(seen.standing).toBe(Standing.STANDING_OUTSIDE);
});

describe('joining', () => {
  test('an open community takes anyone in at once, and counts them', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const bia = testCommunities.newPerson();
    expect((await testCommunities.join({ userId: bia, communityId })).outcome).toBe(
      JoinOutcome.JOIN_OUTCOME_JOINED,
    );
    expect((await testCommunities.join({ userId: bia, communityId })).outcome).toBe(
      JoinOutcome.JOIN_OUTCOME_ALREADY_MEMBER,
    );
    const { community } = await testCommunities.getCommunity({ communityId, viewerId: bia });
    expect(community?.memberCount).toBe(2);
    const { members, total } = await testCommunities.listMembers({ communityId, page: 1 });
    expect(total).toBe(2);
    expect(members.map(({ userId, role }) => [userId, role])).toEqual([
      [bia, Role.ROLE_MEMBER],
      [ana, Role.ROLE_OWNER],
    ]);
  });

  test('the same person joining many times at once is one member', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const bia = testCommunities.newPerson();
    await Promise.all(
      Array.from({ length: 8 }, () => testCommunities.join({ userId: bia, communityId })),
    );
    const { community } = await testCommunities.getCommunity({ communityId, viewerId: bia });
    expect(community?.memberCount).toBe(2);
  });

  test('a moderated community keeps a request for the owner and moderators', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana, {
      access: Access.ACCESS_MODERATED,
    });
    const [bia, caio, duda] = [
      testCommunities.newPerson(),
      testCommunities.newPerson(),
      testCommunities.newPerson(),
    ] as [string, string, string];
    for (const userId of [bia, caio]) {
      expect((await testCommunities.join({ userId, communityId })).outcome).toBe(
        JoinOutcome.JOIN_OUTCOME_REQUESTED,
      );
    }
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_REQUESTED);
    expect((await testCommunities.getPending({ userId: ana })).joinRequests).toBe(2);
    const listed = await testCommunities.listCommunitiesOf({ userId: ana, page: 1 });
    expect(
      listed.communities.find(({ community }) => community?.id === communityId)?.waitingRequests,
    ).toBe(2);
    expect(
      (await testCommunities.getCommunity({ communityId, viewerId: ana })).waitingRequests,
    ).toBe(2);

    // Someone outside sees no request, and answers none.
    expect((await testCommunities.listJoinRequests({ communityId, viewerId: duda })).total).toBe(0);
    const byDuda = await testCommunities.answerJoinRequests({
      communityId,
      viewerId: duda,
      userIds: [bia],
      accept: true,
    });
    expect(byDuda.answered).toBe(0);

    const { requests } = await testCommunities.listJoinRequests({ communityId, viewerId: ana });
    expect(requests.map(({ userId }) => userId)).toEqual([bia, caio]);
    await testCommunities.answerJoinRequests({
      communityId,
      viewerId: ana,
      userIds: [bia],
      accept: true,
    });
    await testCommunities.answerJoinRequests({
      communityId,
      viewerId: ana,
      userIds: [caio],
      accept: false,
    });
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_MEMBER);
    expect(await standing(communityId, caio)).toBe(Standing.STANDING_OUTSIDE);
    expect((await testCommunities.getPending({ userId: ana })).joinRequests).toBe(0);
  });

  test('two moderators accepting the same request at once count it once', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana, {
      access: Access.ACCESS_MODERATED,
    });
    const mod = testCommunities.newPerson();
    await testCommunities.join({ userId: mod, communityId });
    await testCommunities.answerJoinRequests({
      communityId,
      viewerId: ana,
      userIds: [mod],
      accept: true,
    });
    await testCommunities.setRole({
      viewerId: ana,
      communityId,
      memberId: mod,
      role: Role.ROLE_MODERATOR,
    });
    const bia = testCommunities.newPerson();
    await testCommunities.join({ userId: bia, communityId });
    const answers = await Promise.all(
      [ana, mod, ana, mod].map((viewerId) =>
        testCommunities.answerJoinRequests({ communityId, viewerId, userIds: [bia], accept: true }),
      ),
    );
    expect(answers.filter(({ answered }) => answered === 1)).toHaveLength(1);
    const { community } = await testCommunities.getCommunity({ communityId, viewerId: ana });
    expect(community?.memberCount).toBe(3);
  });

  test('a request accepted for someone already in the most communities stays, in its place', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana, {
      access: Access.ACCESS_MODERATED,
    });
    const bia = testCommunities.newPerson();
    await testCommunities.join({ userId: bia, communityId });
    // Bia is in so many others that this one would pass the limit.
    await testCommunities.database.query(
      `WITH made AS (
         INSERT INTO communities (name, description, category, language, country, access,
           content, forum, polls, events, member_count)
         SELECT 'Filler', 'Filler', 'other', 'pt-BR', 'BR', 'open', 'everyone', 'shown',
           'shown', 'shown', 1
         FROM generate_series(1, $2) RETURNING id
       )
       INSERT INTO members (community_id, user_id, role) SELECT id, $1, 'member' FROM made`,
      [bia, MAX_MEMBERSHIPS],
    );
    const accept = () =>
      testCommunities.answerJoinRequests({
        communityId,
        viewerId: ana,
        userIds: [bia],
        accept: true,
      });
    expect(await accept()).toEqual({ answered: 0, full: 1 });
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_REQUESTED);

    await testCommunities.database.query(
      `DELETE FROM communities WHERE id = (
         SELECT community_id FROM members m JOIN communities c ON c.id = m.community_id
         WHERE m.user_id = $1 AND c.name = 'Filler' LIMIT 1
       )`,
      [bia],
    );
    expect(await accept()).toEqual({ answered: 1, full: 0 });
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_MEMBER);
  });

  test('a community no longer moderated lets its requests go', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana, {
      access: Access.ACCESS_MODERATED,
    });
    const bia = testCommunities.newPerson();
    await testCommunities.join({ userId: bia, communityId });
    await testCommunities.editCommunity({ ownerId: ana, communityId, draft: draft() });
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_OUTSIDE);
    expect((await testCommunities.getPending({ userId: ana })).joinRequests).toBe(0);
  });

  test('members leaving while the owner changes roles and deletes: every call is answered', async () => {
    for (let round = 0; round < 3; round += 1) {
      const ana = testCommunities.newPerson();
      const communityId = await testCommunities.newCommunity(ana);
      const others = Array.from({ length: 8 }, () => testCommunities.newPerson());
      for (const userId of others) await testCommunities.join({ userId, communityId });
      await Promise.all([
        ...others.map((userId) => testCommunities.leave({ userId, communityId })),
        ...others.map((memberId) =>
          testCommunities.setRole({
            viewerId: ana,
            communityId,
            memberId,
            role: Role.ROLE_MODERATOR,
          }),
        ),
        ...others.map((userId) => testCommunities.erase(userId)),
        testCommunities.deleteCommunity({ ownerId: ana, communityId }),
      ]);
    }
  });

  test('leaving takes a member out, but never the owner', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = (await testCommunities.members(communityId, 1)) as [string];
    expect((await testCommunities.leave({ userId: ana, communityId })).left).toBe(false);
    expect((await testCommunities.leave({ userId: bia, communityId })).left).toBe(true);
    const { community } = await testCommunities.getCommunity({ communityId, viewerId: bia });
    expect(community?.memberCount).toBe(1);
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_OUTSIDE);
  });

  test('lists a person’s communities by name, and those two people share', async () => {
    const ana = testCommunities.newPerson();
    const bia = testCommunities.newPerson();
    const zebra = await testCommunities.newCommunity(ana, { name: 'Zebras' });
    const abelha = await testCommunities.newCommunity(ana, { name: 'abelhas' });
    await testCommunities.newCommunity(bia, { name: 'Só da Bia' });
    await testCommunities.join({ userId: bia, communityId: zebra });
    await testCommunities.join({ userId: bia, communityId: abelha });
    const { communities, total } = await testCommunities.listCommunitiesOf({
      userId: ana,
      page: 1,
    });
    expect(total).toBe(2);
    expect(communities.map(({ community }) => community?.name)).toEqual(['abelhas', 'Zebras']);
    expect(communities.every(({ role }) => role === Role.ROLE_OWNER)).toBe(true);
    const common = await testCommunities.listCommonCommunities({
      userId: ana,
      otherId: bia,
      page: 1,
    });
    expect(common.total).toBe(2);
    expect(common.communities.map(({ id }) => id)).toEqual([abelha, zebra]);
  });
});

describe('a validated community', () => {
  test('takes in only who opens the link sent to its domain', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana, {
      access: Access.ACCESS_VALIDATED,
      emailDomain: 'example.edu',
    });
    await testCommunities.validations();
    const bia = testCommunities.newPerson();
    const caio = testCommunities.newPerson();
    expect((await testCommunities.join({ userId: bia, communityId })).outcome).toBe(
      JoinOutcome.JOIN_OUTCOME_NEEDS_ADDRESS,
    );
    const wrong = await testCommunities.askValidation({
      userId: bia,
      communityId,
      address: 'bia@example.com',
    });
    expect(wrong.outcome).toEqual({
      $case: 'denial',
      value: ValidationDenial.VALIDATION_DENIAL_WRONG_DOMAIN,
    });
    const asked = await testCommunities.askValidation({
      userId: bia,
      communityId,
      address: 'bia@cs.Example.edu',
    });
    expect(asked.outcome).toEqual({ $case: 'sent', value: true });
    const [sent] = await testCommunities.validations();
    expect(sent).toMatchObject({
      userId: bia,
      communityId,
      communityName: 'Eu adoro pão de queijo',
      address: 'bia@cs.Example.edu',
    });
    const token = sent?.token as string;

    expect((await testCommunities.validate({ userId: caio, token })).outcome).toBe(
      ValidateOutcome.VALIDATE_OUTCOME_INVALID,
    );
    const joined = await testCommunities.validate({ userId: bia, token });
    expect(joined).toEqual({ outcome: ValidateOutcome.VALIDATE_OUTCOME_JOINED, communityId });
    expect((await testCommunities.validate({ userId: bia, token })).outcome).toBe(
      ValidateOutcome.VALIDATE_OUTCOME_INVALID,
    );
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_MEMBER);
  });

  test('a link sent before a ban no longer lets the person in', async () => {
    const [ana, bia] = [testCommunities.newPerson(), testCommunities.newPerson()];
    const communityId = await testCommunities.newCommunity(ana, {
      access: Access.ACCESS_VALIDATED,
      emailDomain: 'example.edu',
    });
    await testCommunities.validations();
    await testCommunities.askValidation({ userId: bia, communityId, address: 'bia@example.edu' });
    const [sent] = await testCommunities.validations();
    await testCommunities.banMember({ communityId, viewerId: ana, memberId: bia });
    const opened = await testCommunities.validate({ userId: bia, token: sent?.token as string });
    expect(opened.outcome).toBe(ValidateOutcome.VALIDATE_OUTCOME_INVALID);
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_BANNED);
  });

  test('a change of type or domain takes away the links sent before it', async () => {
    const ana = testCommunities.newPerson();
    const validated = { access: Access.ACCESS_VALIDATED, emailDomain: 'example.edu' };
    const communityId = await testCommunities.newCommunity(ana, validated);
    const [bia, caio] = [testCommunities.newPerson(), testCommunities.newPerson()];
    await testCommunities.validations();
    await testCommunities.askValidation({ userId: bia, communityId, address: 'bia@example.edu' });
    await testCommunities.askValidation({ userId: caio, communityId, address: 'caio@example.edu' });
    const tokens = (await testCommunities.validations()).map(({ token }) => token);

    // The same domain kept: the links still work.
    await testCommunities.editCommunity({
      ownerId: ana,
      communityId,
      draft: draft({ ...validated, name: 'Pão de queijo' }),
    });
    expect(
      (await testCommunities.validate({ userId: bia, token: tokens[0] as string })).outcome,
    ).toBe(ValidateOutcome.VALIDATE_OUTCOME_JOINED);
    await testCommunities.editCommunity({
      ownerId: ana,
      communityId,
      draft: draft({ ...validated, emailDomain: 'example.org' }),
    });
    expect(
      (await testCommunities.validate({ userId: caio, token: tokens[1] as string })).outcome,
    ).toBe(ValidateOutcome.VALIDATE_OUTCOME_INVALID);
    expect(await standing(communityId, caio)).toBe(Standing.STANDING_OUTSIDE);
  });

  test('refuses what is not shaped like one address', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana, {
      access: Access.ACCESS_VALIDATED,
      emailDomain: 'example.edu',
    });
    const bia = testCommunities.newPerson();
    for (const address of [
      `${'b'.repeat(250)}@example.edu`,
      'bia caio@example.edu',
      'bia@@example.edu',
      '@example.edu',
    ]) {
      const { outcome } = await testCommunities.askValidation({
        userId: bia,
        communityId,
        address,
      });
      expect(outcome).toEqual({
        $case: 'denial',
        value: ValidationDenial.VALIDATION_DENIAL_WRONG_DOMAIN,
      });
    }
  });

  test('a link expires, and the links of a day are limited', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana, {
      access: Access.ACCESS_VALIDATED,
      emailDomain: 'example.edu',
    });
    const bia = testCommunities.newPerson();
    const ask = () =>
      testCommunities.askValidation({ userId: bia, communityId, address: 'bia@example.edu' });
    await testCommunities.validations();
    await ask();
    const [sent] = await testCommunities.validations();
    await testCommunities.database.query(
      `UPDATE validations SET expires_at = now() WHERE user_id = $1`,
      [bia],
    );
    expect(
      (await testCommunities.validate({ userId: bia, token: sent?.token as string })).outcome,
    ).toBe(ValidateOutcome.VALIDATE_OUTCOME_INVALID);
    const answers = await Promise.all(Array.from({ length: 12 }, ask));
    expect(answers.filter(({ outcome }) => outcome?.$case === 'sent')).toHaveLength(9);
  });
});

describe('owner and moderators', () => {
  test('at most ten moderators, however many are named at once', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const people = await testCommunities.members(communityId, MAX_MODERATORS + 3);
    const answers = await Promise.all(
      people.map((memberId) =>
        testCommunities.setRole({
          viewerId: ana,
          communityId,
          memberId,
          role: Role.ROLE_MODERATOR,
        }),
      ),
    );
    expect(answers.filter(({ outcome }) => outcome?.$case === 'done')).toHaveLength(MAX_MODERATORS);
    expect(answers.filter(({ outcome }) => outcome?.$case === 'denial')).toEqual(
      Array.from({ length: 3 }, () => ({
        outcome: { $case: 'denial', value: RoleDenial.ROLE_DENIAL_TOO_MANY_MODERATORS },
      })),
    );
    const { community } = await testCommunities.getCommunity({ communityId, viewerId: ana });
    expect(community?.moderatorIds).toHaveLength(MAX_MODERATORS);

    // A moderator names nobody.
    const byModerator = await testCommunities.setRole({
      viewerId: community?.moderatorIds[0] as string,
      communityId,
      memberId: people.at(-1) as string,
      role: Role.ROLE_MODERATOR,
    });
    expect(byModerator.outcome).toEqual({
      $case: 'denial',
      value: RoleDenial.ROLE_DENIAL_NOT_OWNER,
    });
  });

  test('a message to the members: by the owner or a moderator, as the rule of 2008 allows', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia, caio, duda] = (await testCommunities.members(communityId, 3)) as [
      string,
      string,
      string,
    ];
    await testCommunities.setRole({
      viewerId: ana,
      communityId,
      memberId: bia,
      role: Role.ROLE_MODERATOR,
    });
    const ask = (senderId: string, id = communityId) =>
      testCommunities.listMessageRecipients({ communityId: id, senderId });
    const denial = (value: MembersMessageDenial) => ({ outcome: { $case: 'denial', value } });
    const edit = (changes: Parameters<typeof draft>[0]) =>
      testCommunities.editCommunity({ ownerId: ana, communityId, draft: draft(changes) });

    // An open community, or a moderated one whose owner did not allow it: nobody writes.
    expect(await ask(ana)).toEqual(denial(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_TURNED_OFF));
    await edit({ access: Access.ACCESS_MODERATED });
    expect(await ask(ana)).toEqual(denial(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_TURNED_OFF));
    await edit({ access: Access.ACCESS_MODERATED, membersMessage: true });

    // The owner and a moderator reach everyone but themselves; a member, nobody.
    const byAna = await ask(ana);
    expect(byAna.outcome?.$case === 'recipients' && byAna.outcome.value.userIds.sort()).toEqual(
      [bia, caio, duda].sort(),
    );
    const byBia = await ask(bia);
    expect(byBia.outcome?.$case === 'recipients' && byBia.outcome.value.userIds.sort()).toEqual(
      [ana, caio, duda].sort(),
    );
    expect(await ask(caio)).toEqual(
      denial(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_NOT_MODERATOR),
    );
    expect(await ask(testCommunities.newPerson())).toEqual(
      denial(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_NOT_MODERATOR),
    );
    expect(await ask(ana, '987654321')).toEqual(
      denial(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_NO_COMMUNITY),
    );

    // At a thousand members it stops.
    await testCommunities.database.query('UPDATE communities SET member_count = $2 WHERE id = $1', [
      communityId,
      MEMBERS_MESSAGE_LIMIT,
    ]);
    expect(await ask(ana)).toEqual(
      denial(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_TOO_MANY_MEMBERS),
    );
  });

  test('the owner hands the community over, and the other accepts it on the home', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia, caio] = (await testCommunities.members(communityId, 2)) as [string, string];
    const outsider = testCommunities.newPerson();
    expect(
      (await testCommunities.offerOwnership({ ownerId: ana, communityId, toId: outsider })).outcome,
    ).toEqual({ $case: 'denial', value: RoleDenial.ROLE_DENIAL_NOT_MEMBER });
    await testCommunities.offerOwnership({ ownerId: ana, communityId, toId: caio });
    // A second offer replaces the first.
    await testCommunities.offerOwnership({ ownerId: ana, communityId, toId: bia });
    expect((await testCommunities.getPending({ userId: caio })).ownershipOffers).toBe(0);
    expect((await testCommunities.getPending({ userId: bia })).ownershipOffers).toBe(1);
    const { offers } = await testCommunities.listOwnershipOffers({ userId: bia });
    expect(offers.map(({ community, fromId }) => [community?.id, fromId])).toEqual([
      [communityId, ana],
    ]);
    expect((await testCommunities.getCommunity({ communityId, viewerId: bia })).offered).toBe(true);

    const answers = await Promise.all([
      testCommunities.answerOwnershipOffer({ userId: bia, communityId, accept: true }),
      testCommunities.answerOwnershipOffer({ userId: bia, communityId, accept: true }),
    ]);
    expect(answers.filter(({ answered }) => answered)).toHaveLength(1);
    expect(await standing(communityId, bia)).toBe(Standing.STANDING_OWNER);
    expect(await standing(communityId, ana)).toBe(Standing.STANDING_MEMBER);
    expect((await testCommunities.leave({ userId: ana, communityId })).left).toBe(true);
  });

  test('an offer refused, or to someone who left, changes nothing', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = (await testCommunities.members(communityId, 1)) as [string];
    await testCommunities.offerOwnership({ ownerId: ana, communityId, toId: bia });
    expect(
      (await testCommunities.answerOwnershipOffer({ userId: bia, communityId, accept: false }))
        .answered,
    ).toBe(true);
    expect(await standing(communityId, ana)).toBe(Standing.STANDING_OWNER);
    await testCommunities.offerOwnership({ ownerId: ana, communityId, toId: bia });
    await testCommunities.leave({ userId: bia, communityId });
    expect(
      (await testCommunities.answerOwnershipOffer({ userId: bia, communityId, accept: true }))
        .answered,
    ).toBe(false);
  });

  test('a community whose owner left goes to the first member who claims it', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia, caio] = (await testCommunities.members(communityId, 2)) as [string, string];
    expect((await testCommunities.claimOwnership({ userId: bia, communityId })).claimed).toBe(
      false,
    );
    await testCommunities.erase(ana);
    const { community } = await testCommunities.getCommunity({ communityId, viewerId: bia });
    expect(community?.ownerId).toBeUndefined();
    expect(community?.memberCount).toBe(2);
    const claims = await Promise.all([
      testCommunities.claimOwnership({ userId: bia, communityId }),
      testCommunities.claimOwnership({ userId: caio, communityId }),
    ]);
    expect(claims.filter(({ claimed }) => claimed)).toHaveLength(1);
  });
});

describe('the forum', () => {
  test('topics come with the latest post first; posts in pages, the oldest first', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = (await testCommunities.members(communityId, 1)) as [string];
    const older = await testCommunities.newTopic(communityId, ana, 'Mais antigo');
    const newer = await testCommunities.newTopic(communityId, ana, 'Mais novo');
    await testCommunities.reply(older.id, bia, '[b]Eu[/b] :)');

    const listed = await testCommunities.listTopics({
      communityId,
      viewerId: bia,
      page: 1,
      limit: 0,
    });
    if (listed.outcome?.$case !== 'topics') throw new Error('no topics');
    expect(listed.outcome.value.topics.map(({ title }) => title)).toEqual([
      'Mais antigo',
      'Mais novo',
    ]);
    expect(listed.outcome.value.topics[0]).toMatchObject({ postCount: 2, lastAuthorId: bia });

    for (let index = 0; index < POSTS_PER_PAGE + 2; index += 1) {
      await testCommunities.forgetFlood();
      await testCommunities.reply(newer.id, bia, `resposta ${index}`);
    }
    const first = await testCommunities.getTopic({
      topicId: newer.id,
      viewerId: bia,
      cursor: undefined,
    });
    if (first.outcome?.$case !== 'topic') throw new Error('no topic');
    const page = first.outcome.value;
    expect(page.posts).toHaveLength(POSTS_PER_PAGE);
    expect(page.posts[0]).toMatchObject({ authorId: ana, first: true });
    expect(page).toMatchObject({ moreBefore: false, moreAfter: true, mayReply: true });

    const next = await testCommunities.getTopic({
      topicId: newer.id,
      viewerId: bia,
      cursor: { at: { $case: 'after', value: page.posts.at(-1)?.id as string } },
    });
    if (next.outcome?.$case !== 'topic') throw new Error('no topic');
    expect(next.outcome.value.posts.map(({ html }) => html)).toEqual([
      'resposta 9',
      'resposta 10',
      'resposta 11',
    ]);
    expect(next.outcome.value).toMatchObject({ moreBefore: true, moreAfter: false });

    const last = await testCommunities.getTopic({
      topicId: newer.id,
      viewerId: bia,
      cursor: { at: { $case: 'last', value: true } },
    });
    if (last.outcome?.$case !== 'topic') throw new Error('no topic');
    expect(last.outcome.value.posts.at(-1)?.html).toBe('resposta 11');
    expect(last.outcome.value.moreBefore).toBe(true);

    const back = await testCommunities.getTopic({
      topicId: newer.id,
      viewerId: bia,
      cursor: { at: { $case: 'before', value: last.outcome.value.posts[0]?.id as string } },
    });
    if (back.outcome?.$case !== 'topic') throw new Error('no topic');
    expect(back.outcome.value.posts[0]?.first).toBe(true);
  });

  test('renders styles and smileys, never HTML', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const topic = await testCommunities.newTopic(communityId, ana);
    const { outcome } = await testCommunities.reply(topic.id, ana, '<script>x</script>[b]oi[/b]');
    if (outcome?.$case !== 'posted') throw new Error('not posted');
    expect(outcome.value.html).not.toContain('<script>');
    expect(outcome.value.html).toContain('<b>oi</b>');
  });

  test('only members write; content for members only is hidden from the others', async () => {
    const ana = testCommunities.newPerson();
    const open = await testCommunities.newCommunity(ana);
    const closed = await testCommunities.newCommunity(ana, {
      content: ContentPrivacy.CONTENT_PRIVACY_MEMBERS,
    });
    const outsider = testCommunities.newPerson();
    const topic = await testCommunities.newTopic(open, ana);
    const reply = await testCommunities.reply(topic.id, outsider, 'oi');
    expect(reply.outcome).toEqual({
      $case: 'denial',
      value: ContentDenial.CONTENT_DENIAL_NOT_MEMBER,
    });
    const seen = await testCommunities.getTopic({
      topicId: topic.id,
      viewerId: outsider,
      cursor: undefined,
    });
    expect(seen.outcome?.$case === 'topic' && seen.outcome.value.mayReply).toBe(false);

    const hidden = await testCommunities.listTopics({
      communityId: closed,
      viewerId: outsider,
      page: 1,
      limit: 0,
    });
    expect(hidden.outcome).toEqual({
      $case: 'denial',
      value: ContentDenial.CONTENT_DENIAL_NOT_MEMBER,
    });
    expect(
      (await testCommunities.getCommunity({ communityId: closed, viewerId: outsider })).seesContent,
    ).toBe(false);
  });

  test('a section turned off is refused', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana, {
      sections: {
        forum: SectionMode.SECTION_MODE_OFF,
        polls: SectionMode.SECTION_MODE_OFF,
        events: SectionMode.SECTION_MODE_OFF,
      },
    });
    const topic = await testCommunities.createTopic({
      communityId,
      authorId: ana,
      title: 'a',
      body: 'b',
      anonymous: false,
    });
    expect(topic.outcome).toEqual({
      $case: 'denial',
      value: ContentDenial.CONTENT_DENIAL_SECTION_OFF,
    });
    const asked = await testCommunities.createPoll({
      ...poll(communityId, ana),
      question: 'q',
      options: answers('a', 'b'),
    });
    expect(asked.outcome).toEqual({
      $case: 'denial',
      value: ContentDenial.CONTENT_DENIAL_SECTION_OFF,
    });
  });

  test('too many posts in a minute wait', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const topic = await testCommunities.newTopic(communityId, ana);
    const answers = await Promise.all(
      Array.from({ length: POSTS_PER_MINUTE + 2 }, (_, index) =>
        testCommunities.reply(topic.id, ana, `${index}`),
      ),
    );
    const refused = answers.filter(({ outcome }) => outcome?.$case === 'denial');
    // The topic itself was one of the ten.
    expect(refused).toHaveLength(3);
    expect(refused[0]?.outcome).toEqual({
      $case: 'denial',
      value: ContentDenial.CONTENT_DENIAL_TOO_FAST,
    });
  });

  test('a post goes by its author, the owner or a moderator; the first only with the topic', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia, caio] = (await testCommunities.members(communityId, 2)) as [string, string];
    const topic = await testCommunities.newTopic(communityId, bia);
    const posted = await testCommunities.reply(topic.id, bia, 'oi');
    const postId = posted.outcome?.$case === 'posted' ? posted.outcome.value.id : '';
    expect(
      (await testCommunities.deletePost({ topicId: topic.id, postId, viewerId: caio })).deleted,
    ).toBe(false);
    const both = await Promise.all([
      testCommunities.deletePost({ topicId: topic.id, postId, viewerId: ana }),
      testCommunities.deletePost({ topicId: topic.id, postId, viewerId: bia }),
      testCommunities.deletePost({ topicId: topic.id, postId, viewerId: ana }),
    ]);
    expect(both.filter(({ deleted }) => deleted)).toHaveLength(1);
    const after = await testCommunities.getTopic({
      topicId: topic.id,
      viewerId: ana,
      cursor: undefined,
    });
    if (after.outcome?.$case !== 'topic') throw new Error('no topic');
    expect(after.outcome.value.topic?.postCount).toBe(1);
    const firstId = after.outcome.value.posts[0]?.id as string;
    expect(
      (await testCommunities.deletePost({ topicId: topic.id, postId: firstId, viewerId: ana }))
        .deleted,
    ).toBe(false);

    expect((await testCommunities.deleteTopic({ topicId: topic.id, viewerId: caio })).deleted).toBe(
      false,
    );
    expect(await testCommunities.deleteTopic({ topicId: topic.id, viewerId: ana })).toEqual({
      deleted: true,
      communityId,
    });
  });

  test('a post counted that never reached Cassandra is uncounted; a topic without its first goes', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const topic = await testCommunities.newTopic(communityId, ana);
    const lost = '018f0000-0000-7000-8000-000000000001';
    await testCommunities.database.query(
      `INSERT INTO writing_posts (post_id, topic_id, author_id) VALUES ($1, $2, $3)`,
      [lost, topic.id, ana],
    );
    await testCommunities.database.query(
      'UPDATE topics SET post_count = post_count + 1 WHERE id = $1',
      [topic.id],
    );
    await testCommunities.cleanUp();
    const after = await testCommunities.getTopic({
      topicId: topic.id,
      viewerId: ana,
      cursor: undefined,
    });
    expect(after.outcome?.$case === 'topic' && after.outcome.value.topic?.postCount).toBe(1);

    const { rows } = await testCommunities.database.query<{ first: string }>(
      'SELECT first_post_id::text AS first FROM topics WHERE id = $1',
      [topic.id],
    );
    await testCommunities.database.query(
      `INSERT INTO writing_posts (post_id, topic_id, author_id) VALUES ($1, $2, $3)`,
      ['018f0000-0000-7000-8000-000000000002', topic.id, ana],
    );
    await testCommunities.database.query('UPDATE topics SET first_post_id = $2 WHERE id = $1', [
      topic.id,
      '018f0000-0000-7000-8000-000000000002',
    ]);
    expect(rows[0]?.first).toBeTruthy();
    await testCommunities.cleanUp();
    const gone = await testCommunities.getTopic({
      topicId: topic.id,
      viewerId: ana,
      cursor: undefined,
    });
    expect(gone.outcome).toEqual({
      $case: 'denial',
      value: ContentDenial.CONTENT_DENIAL_NOT_FOUND,
    });
  });
});

describe('what the search may know', () => {
  test('a community goes out whole at each change, with a larger version, and when it goes', async () => {
    const ana = testCommunities.newPerson();
    await testCommunities.searchable();
    const communityId = await testCommunities.newCommunity(ana);
    const [created] = await testCommunities.searchable();
    expect(created).toEqual({
      $case: 'community',
      value: {
        communityId,
        version: expect.any(Number),
        name: 'Eu adoro pão de queijo',
        description: 'Para quem não vive sem.',
        category: 'food_drink_wine',
        language: 'pt-BR',
        country: 'BR',
        memberCount: 1,
        unsafe: false,
      },
    });
    const topic = await testCommunities.newTopic(communityId, ana);
    const [first] = await testCommunities.searchable();

    // Content for members only: the community, and each topic told again, hidden.
    await testCommunities.editCommunity({
      ownerId: ana,
      communityId,
      draft: draft({ content: ContentPrivacy.CONTENT_PRIVACY_MEMBERS }),
    });
    const [edited, hidden] = await testCommunities.searchable();
    if (created?.$case !== 'community' || edited?.$case !== 'community') throw new Error('untold');
    expect(edited.value.version).toBeGreaterThan(created.value.version);
    if (first?.$case !== 'topic' || hidden?.$case !== 'topic') throw new Error('untold');
    expect(hidden.value).toMatchObject({ topicId: topic.id, shown: false });
    expect(hidden.value.version).toBeGreaterThan(first.value.version);

    // Changed again, its topics still hidden: the community alone.
    await testCommunities.editCommunity({
      ownerId: ana,
      communityId,
      draft: draft({ name: 'Pão de queijo', content: ContentPrivacy.CONTENT_PRIVACY_MEMBERS }),
    });
    expect((await testCommunities.searchable()).map((event) => event?.$case)).toEqual([
      'community',
    ]);

    await testCommunities.deleteCommunity({ ownerId: ana, communityId });
    expect(await testCommunities.searchable()).toEqual([
      { $case: 'topicGone', value: { topicId: topic.id, communityId } },
      { $case: 'communityGone', value: { communityId } },
    ]);
  });

  test('closed while its topics are written: the newest word on each topic hides it', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const writers = (await testCommunities.members(communityId, 4)) as string[];
    const topic = await testCommunities.newTopic(communityId, ana);
    await testCommunities.forgetFlood();
    await testCommunities.searchable();

    await Promise.all([
      ...writers.map((authorId, index) =>
        index % 2
          ? testCommunities.reply(topic.id, authorId, 'Eu também')
          : testCommunities.newTopic(communityId, authorId, `Tópico ${index}`),
      ),
      testCommunities.editCommunity({
        ownerId: ana,
        communityId,
        draft: draft({ content: ContentPrivacy.CONTENT_PRIVACY_MEMBERS }),
      }),
    ]);

    // What the search keeps of each topic is its copy of the largest version.
    const newest = new Map<string, { version: number; shown: boolean }>();
    for (const event of await testCommunities.searchable()) {
      if (event?.$case !== 'topic') continue;
      const { topicId, version, shown } = event.value;
      if ((newest.get(topicId)?.version ?? -1) < version) newest.set(topicId, { version, shown });
    }
    expect(newest.size).toBe(3);
    expect([...newest.values()].every(({ shown }) => !shown)).toBe(true);
  });

  test('the members are told now and then, only when their count changed', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    await testCommunities.members(communityId, 2);
    await testCommunities.announceCounts();
    const told = (await testCommunities.searchable()).filter(
      (event) => event?.$case === 'community' && event.value.communityId === communityId,
    );
    expect(told.at(-1)?.$case === 'community' && told.at(-1)?.value).toMatchObject({
      memberCount: 3,
    });
    await testCommunities.announceCounts();
    expect(await testCommunities.searchable()).toEqual([]);
  });

  test('a topic goes out with its first post as plain text, at each post, and when it goes', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = (await testCommunities.members(communityId, 1)) as [string];
    await testCommunities.searchable();
    const { outcome } = await testCommunities.createTopic({
      communityId,
      authorId: ana,
      title: 'Receita da vó',
      body: '[b]Polvilho[/b] azedo [:)]\ne queijo minas',
      anonymous: false,
    });
    if (outcome?.$case !== 'created') throw new Error('no topic');
    const topicId = outcome.value.id;
    const [created] = await testCommunities.searchable();
    expect(created).toEqual({
      $case: 'topic',
      value: {
        topicId,
        communityId,
        version: expect.any(Number),
        title: 'Receita da vó',
        text: 'Polvilho azedo e queijo minas',
        postCount: 1,
        lastPostAt: expect.any(Number),
        shown: true,
        unsafe: false,
      },
    });

    await testCommunities.reply(topicId, bia, 'Que delícia');
    const [replied] = await testCommunities.searchable();
    expect(replied?.$case === 'topic' && replied.value).toMatchObject({ postCount: 2 });

    await testCommunities.deleteTopic({ topicId, viewerId: ana });
    expect(await testCommunities.searchable()).toEqual([
      { $case: 'topicGone', value: { topicId, communityId } },
    ]);
  });

  test('every community and topic, in pages in order of id, for building the index again', async () => {
    const ana = testCommunities.newPerson();
    // Ids are random: the smaller comes first.
    const [first, second] = [
      await testCommunities.newCommunity(ana),
      await testCommunities.newCommunity(ana),
    ].toSorted((one, other) => (BigInt(one) < BigInt(other) ? -1 : 1));
    const { communities } = await testCommunities.listSearchableCommunities({
      afterId: first as string,
      limit: 1_000,
    });
    expect(communities.map(({ communityId }) => communityId)).toContain(second);
    expect(communities.map(({ communityId }) => communityId)).not.toContain(first);

    const topic = await testCommunities.newTopic(second as string, ana);
    const topics = await testCommunities.listSearchableTopics({ afterId: '', limit: 1_000 });
    expect(topics.topics.map(({ topicId }) => topicId)).toContain(topic.id);
    expect(
      await testCommunities.listSearchableTopics({ afterId: 'not a uuid', limit: 1 }).catch(String),
    ).toMatch(/INVALID_ARGUMENT/);
  });
});

describe('polls', () => {
  test('one vote per member, however many arrive at once', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = (await testCommunities.members(communityId, 1)) as [string];
    const outsider = testCommunities.newPerson();
    const { outcome } = await testCommunities.createPoll({
      ...poll(communityId, bia),
      question: 'Com ou sem café?',
      options: answers('Com', ' ', 'Sem'),
    });
    if (outcome?.$case !== 'created') throw new Error('no poll');
    const pollId = outcome.value.id;
    expect(outcome.value.options.map(({ text }) => text)).toEqual(['Com', 'Sem']);

    const votes = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        testCommunities.vote({ pollId, voterId: ana, options: [index % 2], visible: false }),
      ),
    );
    expect(
      votes.filter(({ outcome: counted }) => counted === VoteOutcome.VOTE_OUTCOME_COUNTED),
    ).toHaveLength(1);
    expect(
      (await testCommunities.vote({ pollId, voterId: outsider, options: [0], visible: false }))
        .outcome,
    ).toBe(VoteOutcome.VOTE_OUTCOME_NOT_MEMBER);
    expect(
      (await testCommunities.vote({ pollId, voterId: bia, options: [5], visible: false })).outcome,
    ).toBe(VoteOutcome.VOTE_OUTCOME_NOT_FOUND);
    await testCommunities.vote({ pollId, voterId: bia, options: [1], visible: false });
    const seen = await testCommunities.getPoll({ pollId, viewerId: bia });
    if (seen.outcome?.$case !== 'poll') throw new Error('no poll');
    expect(seen.outcome.value.poll?.totalVotes).toBe(2);
    expect(seen.outcome.value.poll?.voted).toEqual([1]);
    expect(seen.outcome.value.mayVote).toBe(false);
  });

  test('a poll that ended takes no vote; at least two options and an end ahead', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const few = await testCommunities.createPoll({
      ...poll(communityId, ana),
      question: 'Só uma?',
      options: answers('Sim'),
    });
    expect(few.outcome).toEqual({ $case: 'denial', value: ContentDenial.CONTENT_DENIAL_EMPTY });
    const past = await testCommunities.createPoll({
      ...poll(communityId, ana),
      question: 'Ontem?',
      options: answers('a', 'b'),
      endsAt: Date.now() - HOUR_MS,
    });
    expect(past.outcome?.$case).toBe('denial');
    const { outcome } = await testCommunities.createPoll({
      ...poll(communityId, ana),
      question: 'Até já',
      options: answers('a', 'b'),
      endsAt: Date.now() + HOUR_MS,
    });
    if (outcome?.$case !== 'created') throw new Error('no poll');
    await testCommunities.database.query(
      `UPDATE polls SET ends_at = now() - interval '1 minute' WHERE id = $1`,
      [outcome.value.id],
    );
    expect(
      (
        await testCommunities.vote({
          pollId: outcome.value.id,
          voterId: ana,
          options: [0],
          visible: false,
        })
      ).outcome,
    ).toBe(VoteOutcome.VOTE_OUTCOME_CLOSED);
  });
});

describe('events', () => {
  test('what has not started first, the nearest first; then the past', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const at = (hours: number, title: string) =>
      testCommunities.createEvent({
        communityId,
        authorId: ana,
        title,
        description: '',
        place: 'Praça',
        startsAt: Date.now() + hours * HOUR_MS,
      });
    await at(-48, 'anteontem');
    await at(72, 'depois');
    await at(-2, 'hoje cedo');
    await at(24, 'amanhã');
    const { outcome } = await testCommunities.listEvents({
      communityId,
      viewerId: ana,
      page: 1,
      limit: 0,
    });
    if (outcome?.$case !== 'events') throw new Error('no events');
    expect(outcome.value.events.map(({ title }) => title)).toEqual([
      'amanhã',
      'depois',
      'hoje cedo',
      'anteontem',
    ]);
    const [bia] = (await testCommunities.members(communityId, 1)) as [string];
    const eventId = outcome.value.events[0]?.id as string;
    expect((await testCommunities.deleteEvent({ eventId, viewerId: bia })).deleted).toBe(false);
    expect((await testCommunities.deleteEvent({ eventId, viewerId: ana })).deleted).toBe(true);
  });
});

describe('denúncias', () => {
  test('a community goes to the staff with its name, description and photo as they are now', async () => {
    const [ana, bia] = [testCommunities.newPerson(), testCommunities.newPerson()];
    const communityId = await testCommunities.newCommunity(ana);
    await testCommunities.setPhoto({ ownerId: ana, communityId, image: await photo() });
    await testCommunities.reports();

    const { reported } = await testCommunities.reportCommunity({
      reporterId: bia,
      communityId,
      reason: Reason.REASON_HATE,
      details: 'ataca um grupo',
    });

    expect(reported).toBe(true);
    const [report, ...more] = await testCommunities.reports();
    expect(more).toEqual([]);
    expect(report).toMatchObject({
      content: { kind: ContentKind.CONTENT_KIND_COMMUNITY, id: communityId, authorId: ana },
      reporterId: bia,
      reason: Reason.REASON_HATE,
      details: 'ataca um grupo',
      evidence: { title: draft().name },
    });
    expect(await sharp(report?.evidence?.image).metadata()).toMatchObject({ format: 'jpeg' });
  });

  test('a community: only the reasons of a community, and only one that exists', async () => {
    const ana = testCommunities.newPerson();
    const report = (communityId: string, reason: Reason) =>
      testCommunities.reportCommunity({ reporterId: ana, communityId, reason, details: '' });

    expect((await report('999999', Reason.REASON_OTHER)).reported).toBe(false);
    await expect(
      report(await testCommunities.newCommunity(ana), Reason.REASON_SPAM),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test('anyone who sees a topic reports it as spam; it stays until the staff decide', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia, caio] = (await testCommunities.members(communityId, 2)) as [string, string];
    const outsider = testCommunities.newPerson();
    const topic = await testCommunities.newTopic(communityId, caio, 'Ganhe dinheiro');
    await testCommunities.reports();

    const report = (reporterId: string) =>
      testCommunities.reportSpam({
        reporterId,
        kind: ContentKind.CONTENT_KIND_TOPIC,
        ids: [topic.id, topic.id],
      });

    expect(await report(bia)).toEqual({ reported: 1, removed: 0 });
    expect(await report(caio)).toEqual({ reported: 0, removed: 0 });
    expect(await report(outsider)).toEqual({ reported: 1, removed: 0 });
    expect(await testCommunities.reports()).toMatchObject([
      { reporterId: bia },
      { reporterId: outsider },
    ]);
    expect(await report(bia)).toEqual({ reported: 1, removed: 0 });
    expect(await testCommunities.reports()).toMatchObject([
      {
        content: {
          kind: ContentKind.CONTENT_KIND_TOPIC,
          id: topic.id,
          authorId: caio,
          placeId: communityId,
        },
        reporterId: bia,
        reason: Reason.REASON_SPAM,
        evidence: { title: 'Ganhe dinheiro' },
      },
    ]);
    const kept = await testCommunities.getTopic({
      topicId: topic.id,
      viewerId: bia,
      cursor: undefined,
    });
    expect(kept.outcome?.$case).toBe('topic');
  });

  test('the staff remove a topic or a community, as their owners would', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const other = await testCommunities.newCommunity(ana);
    const topic = await testCommunities.newTopic(communityId, ana, 'Spam');
    await testCommunities.searchable();

    await testCommunities.staffSay({
      $case: 'removed',
      value: {
        content: {
          kind: ContentKind.CONTENT_KIND_TOPIC,
          id: topic.id,
          authorId: ana,
          placeId: communityId,
        },
      },
    });
    await testCommunities.staffSay({
      $case: 'removed',
      value: {
        content: {
          kind: ContentKind.CONTENT_KIND_COMMUNITY,
          id: other,
          authorId: ana,
          placeId: '',
        },
      },
    });

    await vi.waitFor(
      async () => {
        const gone = await testCommunities.getTopic({
          topicId: topic.id,
          viewerId: ana,
          cursor: undefined,
        });
        expect(gone.outcome).toEqual({
          $case: 'denial',
          value: ContentDenial.CONTENT_DENIAL_NOT_FOUND,
        });
        expect((await testCommunities.getCards({ communityIds: [other] })).cards).toEqual([]);
      },
      { timeout: 20_000, interval: 200 },
    );
    expect((await testCommunities.searchable()).map((event) => event?.$case)).toEqual(
      expect.arrayContaining(['topicGone', 'communityGone']),
    );
  });

  test('a community marked unsafe says so, and the search learns it of the community and its topics', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    await testCommunities.newTopic(communityId, ana, 'Um tópico');
    await testCommunities.searchable();
    const content = {
      kind: ContentKind.CONTENT_KIND_COMMUNITY,
      id: communityId,
      authorId: ana,
      placeId: '',
    };

    await testCommunities.staffSay({ $case: 'marked', value: { content, unsafe: true } });

    await vi.waitFor(
      async () => {
        expect(
          (await testCommunities.getCards({ communityIds: [communityId] })).cards[0]?.unsafe,
        ).toBe(true);
      },
      { timeout: 20_000, interval: 200 },
    );
    const told = await testCommunities.searchable();
    expect(
      told.map((event) =>
        event?.$case === 'community' || event?.$case === 'topic' ? event.value.unsafe : undefined,
      ),
    ).toEqual([true, true]);
    expect(
      (await testCommunities.getCommunity({ communityId, viewerId: ana })).community?.unsafe,
    ).toBe(true);
  });
});

describe('someone who leaves Orkult', () => {
  test('leaves every community, and everything they wrote goes', async () => {
    const ana = testCommunities.newPerson();
    const communityId = await testCommunities.newCommunity(ana);
    const [bia] = (await testCommunities.members(communityId, 1)) as [string];
    const anasTopic = await testCommunities.newTopic(communityId, ana);
    const biasTopic = await testCommunities.newTopic(communityId, bia, 'Da Bia');
    await testCommunities.reply(anasTopic.id, bia, 'da bia');
    await testCommunities.reply(biasTopic.id, ana, 'da ana');
    const asked = await testCommunities.createPoll({
      ...poll(communityId, ana),
      question: 'q',
      options: answers('a', 'b'),
    });
    const biasPoll = await testCommunities.createPoll({
      ...poll(communityId, bia),
      question: 'q',
      options: answers('a', 'b'),
    });
    const biasPollId = biasPoll.outcome?.$case === 'created' ? biasPoll.outcome.value.id : '';
    await testCommunities.vote({ pollId: biasPollId, voterId: ana, options: [0], visible: false });

    await testCommunities.deleteAccount(ana);
    await testCommunities.erase(ana);
    expect(await standing(communityId, ana)).toBe(Standing.STANDING_OUTSIDE);
    const { community } = await testCommunities.getCommunity({ communityId, viewerId: bia });
    expect(community).toMatchObject({ memberCount: 1, ownerId: undefined });
    expect(
      (await testCommunities.getTopic({ topicId: anasTopic.id, viewerId: bia, cursor: undefined }))
        .outcome?.$case,
    ).toBe('denial');
    const left = await testCommunities.getTopic({
      topicId: biasTopic.id,
      viewerId: bia,
      cursor: undefined,
    });
    if (left.outcome?.$case !== 'topic') throw new Error('no topic');
    expect(left.outcome.value.posts.map(({ authorId }) => authorId)).toEqual([bia]);
    expect(left.outcome.value.topic).toMatchObject({ postCount: 1, lastAuthorId: bia });
    const polls = await testCommunities.listPolls({
      communityId,
      viewerId: bia,
      page: 1,
      limit: 0,
    });
    if (polls.outcome?.$case !== 'polls') throw new Error('no polls');
    expect(polls.outcome.value.polls.map(({ id }) => id)).toEqual([biasPollId]);
    expect(polls.outcome.value.polls[0]?.totalVotes).toBe(0);
    expect(asked.outcome?.$case).toBe('created');

    // Nothing comes back for them.
    expect((await testCommunities.join({ userId: ana, communityId })).outcome).toBe(
      JoinOutcome.JOIN_OUTCOME_NO_PROFILE,
    );
  });
});
