import { keysOf } from '@orkult/contracts/profile-fields';
import { Audience, CrushDenial, CrushList, TeaserDenial } from '@orkult/contracts/profiles';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { newPerson as makePerson } from './support/people.js';
import { startProfiles, type TestProfiles, untilRead } from './support/profiles.js';

let testProfiles: TestProfiles;

beforeAll(async () => {
  testProfiles = await startProfiles();
}, 180_000);

afterAll(() => testProfiles.stop());

const newPerson = () => makePerson(testProfiles);

/** Someone who filled in the personal tab: the menu of their profile is open. */
async function openPerson(): Promise<string> {
  const userId = await newPerson();
  await testProfiles.updateFields({
    userId,
    tab: 'personal',
    fields: [{ name: 'headline', values: ['Always smiling'] }],
    keys: keysOf('personal').map((key) => ({ key, audience: Audience.AUDIENCE_FRIENDS })),
  });
  return userId;
}

function crush(ownerId: string, personId: string, on = true) {
  return testProfiles.setOnList({ ownerId, personId, list: CrushList.CRUSH_LIST_CRUSHES, on });
}

const matches = async () =>
  (await testProfiles.announcedCrushes()).filter((event) => event?.$case === 'matched');

describe('the lists', () => {
  test('each list keeps its own people, newest first, and only its owner reads them', async () => {
    const [owner, first, second] = await Promise.all([newPerson(), openPerson(), openPerson()]);
    await crush(owner, first);
    await crush(owner, second);
    await testProfiles.setOnList({
      ownerId: owner,
      personId: first,
      list: CrushList.CRUSH_LIST_HOT,
      on: true,
    });

    expect(await testProfiles.getLists({ ownerId: owner })).toEqual({
      crushIds: [second, first],
      hotIds: [first],
    });
    expect(await testProfiles.getCrushMenu({ viewerId: owner, ownerId: first })).toEqual({
      open: true,
      onCrushes: true,
      onHot: true,
    });
    // The one on the list sees nothing of it.
    expect(await testProfiles.getLists({ ownerId: first })).toEqual({ crushIds: [], hotIds: [] });
  });

  test('only someone else who filled in the personal tab can be put on one', async () => {
    const [owner, closed] = await Promise.all([newPerson(), newPerson()]);
    expect((await crush(owner, closed)).outcome).toEqual({
      $case: 'denial',
      value: CrushDenial.CRUSH_DENIAL_NOT_OPEN,
    });
    expect((await crush(owner, owner)).outcome?.$case).toBe('denial');
    expect(await testProfiles.getCrushMenu({ viewerId: owner, ownerId: closed })).toEqual({
      open: false,
      onCrushes: false,
      onHot: false,
    });
  });

  test('taking someone off works even once their tab is empty again', async () => {
    const [owner, person] = await Promise.all([newPerson(), openPerson()]);
    await crush(owner, person);
    await testProfiles.updateFields({
      userId: person,
      tab: 'personal',
      fields: [],
      keys: keysOf('personal').map((key) => ({ key, audience: Audience.AUDIENCE_FRIENDS })),
    });
    expect((await crush(owner, person, false)).outcome?.$case).toBe('set');
    expect((await testProfiles.getLists({ ownerId: owner })).crushIds).toEqual([]);
  });
});

describe('a match', () => {
  test('is told to both, once, even if one takes the other off and on again', async () => {
    const [ana, ben] = await Promise.all([openPerson(), openPerson()]);
    await testProfiles.announcedCrushes();
    await crush(ana, ben);
    expect(await matches()).toEqual([]);

    await crush(ben, ana);
    await untilRead(async () =>
      expect(await matches()).toEqual([
        { $case: 'matched', value: { userId: ben, matchId: ana } },
        { $case: 'matched', value: { userId: ana, matchId: ben } },
      ]),
    );

    await crush(ana, ben, false);
    await crush(ana, ben);
    expect(await matches()).toEqual([]);
  });

  test('two people adding each other at the same moment are told once', async () => {
    for (let round = 0; round < 5; round += 1) {
      const [ana, ben] = await Promise.all([openPerson(), openPerson()]);
      await testProfiles.announcedCrushes();
      await Promise.all([crush(ana, ben), crush(ben, ana)]);
      await untilRead(async () => expect(await matches()).toHaveLength(2));
    }
  });

  test('is not told between people who ignore each other, but the list keeps them', async () => {
    const [ana, ben] = await Promise.all([openPerson(), openPerson()]);
    testProfiles.ignores(ben, ana);
    await crush(ana, ben);
    await testProfiles.announcedCrushes();
    await crush(ben, ana);
    expect(await matches()).toEqual([]);
    expect((await testProfiles.getLists({ ownerId: ben })).crushIds).toEqual([ana]);
  });
});

describe('a teaser', () => {
  test('goes in the topic for its recipient, written as one line', async () => {
    const [from, to] = await Promise.all([newPerson(), openPerson()]);
    await testProfiles.announcedCrushes();
    const { outcome } = await testProfiles.sendTeaser({
      fromId: from,
      toId: to,
      text: '  How can someone so lovely\n be single?  ',
    });
    expect(outcome?.$case).toBe('queued');
    expect(await testProfiles.announcedCrushes()).toEqual([
      {
        $case: 'teaserSent',
        value: { fromId: from, toId: to, text: 'How can someone so lovely be single?' },
      },
    ]);
  });

  test('one a day to the same person; to someone else it still goes', async () => {
    const [from, to, other] = await Promise.all([newPerson(), openPerson(), openPerson()]);
    await testProfiles.sendTeaser({ fromId: from, toId: to, text: 'Hi!' });
    expect(
      (await testProfiles.sendTeaser({ fromId: from, toId: to, text: 'Hi again' })).outcome,
    ).toEqual({ $case: 'denial', value: TeaserDenial.TEASER_DENIAL_TOO_SOON });
    expect(
      (await testProfiles.sendTeaser({ fromId: from, toId: other, text: 'Hi!' })).outcome?.$case,
    ).toBe('queued');
  });

  test('sent many times at once, only one goes', async () => {
    const [from, to] = await Promise.all([newPerson(), openPerson()]);
    await testProfiles.announcedCrushes();
    const answers = await Promise.all(
      Array.from({ length: 8 }, () =>
        testProfiles.sendTeaser({ fromId: from, toId: to, text: 'Hi!' }),
      ),
    );
    expect(answers.filter(({ outcome }) => outcome?.$case === 'queued')).toHaveLength(1);
    expect(await testProfiles.announcedCrushes()).toHaveLength(1);
  });

  test('is refused empty, too long, to oneself or to a closed profile', async () => {
    const [from, to, closed] = await Promise.all([newPerson(), openPerson(), newPerson()]);
    const denial = async (toId: string, text: string) =>
      (await testProfiles.sendTeaser({ fromId: from, toId, text })).outcome;
    expect(await denial(to, '   ')).toEqual({
      $case: 'denial',
      value: TeaserDenial.TEASER_DENIAL_EMPTY,
    });
    expect(await denial(to, 'x'.repeat(201))).toEqual({
      $case: 'denial',
      value: TeaserDenial.TEASER_DENIAL_TOO_LONG,
    });
    expect(await denial(from, 'Hi')).toEqual({
      $case: 'denial',
      value: TeaserDenial.TEASER_DENIAL_NOT_OPEN,
    });
    expect(await denial(closed, 'Hi')).toEqual({
      $case: 'denial',
      value: TeaserDenial.TEASER_DENIAL_NOT_OPEN,
    });
  });

  test('to someone who ignores the sender seems to go, but nothing is announced', async () => {
    const [from, to] = await Promise.all([newPerson(), openPerson()]);
    testProfiles.ignores(to, from);
    await testProfiles.announcedCrushes();
    expect(
      (await testProfiles.sendTeaser({ fromId: from, toId: to, text: 'Hi!' })).outcome?.$case,
    ).toBe('queued');
    expect(await testProfiles.announcedCrushes()).toEqual([]);
  });
});

test('an erased account leaves no list, match or teaser behind, on either side', async () => {
  const [ana, ben] = await Promise.all([openPerson(), openPerson()]);
  await crush(ana, ben);
  await crush(ben, ana);
  await testProfiles.sendTeaser({ fromId: ben, toId: ana, text: 'Hi!' });

  await testProfiles.deleteAccount(ana);
  await untilRead(async () => {
    const { rows } = await testProfiles.database.query<{ left: number }>(
      `SELECT (SELECT count(*) FROM crush_lists WHERE $1 IN (owner_id, person_id))
            + (SELECT count(*) FROM crush_matches WHERE $1 IN (low_id, high_id))
            + (SELECT count(*) FROM teasers WHERE $1 IN (from_id, to_id)) AS left`,
      [ana],
    );
    expect(Number(rows[0]?.left)).toBe(0);
  });
  expect(await testProfiles.getLists({ ownerId: ben })).toEqual({ crushIds: [], hotIds: [] });
});
