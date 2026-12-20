import { keysOf } from '@orkult/contracts/profile-fields';
import { Audience, CrushDenial, CrushList, TeaserDenial } from '@orkult/contracts/profiles';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { newPerson as makePerson } from './support/people.js';
import { type Perfil, startPerfil, untilRead } from './support/perfil.js';

let perfil: Perfil;

beforeAll(async () => {
  perfil = await startPerfil();
}, 180_000);

afterAll(() => perfil.stop());

const newPerson = () => makePerson(perfil);

/** Someone who filled in the personal tab: the menu of their profile is open. */
async function openPerson(): Promise<string> {
  const userId = await newPerson();
  await perfil.updateFields({
    userId,
    tab: 'personal',
    fields: [{ name: 'headline', values: ['Always smiling'] }],
    keys: keysOf('personal').map((key) => ({ key, audience: Audience.AUDIENCE_FRIENDS })),
  });
  return userId;
}

function crush(ownerId: string, personId: string, on = true) {
  return perfil.setOnList({ ownerId, personId, list: CrushList.CRUSH_LIST_CRUSHES, on });
}

const matches = async () =>
  (await perfil.announcedCrushes()).filter((event) => event?.$case === 'matched');

describe('the lists', () => {
  test('each list keeps its own people, newest first, and only its owner reads them', async () => {
    const [owner, first, second] = await Promise.all([newPerson(), openPerson(), openPerson()]);
    await crush(owner, first);
    await crush(owner, second);
    await perfil.setOnList({
      ownerId: owner,
      personId: first,
      list: CrushList.CRUSH_LIST_HOT,
      on: true,
    });

    expect(await perfil.getLists({ ownerId: owner })).toEqual({
      crushIds: [second, first],
      hotIds: [first],
    });
    expect(await perfil.getCrushMenu({ viewerId: owner, ownerId: first })).toEqual({
      open: true,
      onCrushes: true,
      onHot: true,
    });
    // The one on the list sees nothing of it.
    expect(await perfil.getLists({ ownerId: first })).toEqual({ crushIds: [], hotIds: [] });
  });

  test('only someone else who filled in the personal tab can be put on one', async () => {
    const [owner, closed] = await Promise.all([newPerson(), newPerson()]);
    expect((await crush(owner, closed)).outcome).toEqual({
      $case: 'denial',
      value: CrushDenial.CRUSH_DENIAL_NOT_OPEN,
    });
    expect((await crush(owner, owner)).outcome?.$case).toBe('denial');
    expect(await perfil.getCrushMenu({ viewerId: owner, ownerId: closed })).toEqual({
      open: false,
      onCrushes: false,
      onHot: false,
    });
  });

  test('taking someone off works even once their tab is empty again', async () => {
    const [owner, person] = await Promise.all([newPerson(), openPerson()]);
    await crush(owner, person);
    await perfil.updateFields({
      userId: person,
      tab: 'personal',
      fields: [],
      keys: keysOf('personal').map((key) => ({ key, audience: Audience.AUDIENCE_FRIENDS })),
    });
    expect((await crush(owner, person, false)).outcome?.$case).toBe('set');
    expect((await perfil.getLists({ ownerId: owner })).crushIds).toEqual([]);
  });
});

describe('a match', () => {
  test('is told to both, once, even if one takes the other off and on again', async () => {
    const [ana, ben] = await Promise.all([openPerson(), openPerson()]);
    await perfil.announcedCrushes();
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
      await perfil.announcedCrushes();
      await Promise.all([crush(ana, ben), crush(ben, ana)]);
      await untilRead(async () => expect(await matches()).toHaveLength(2));
    }
  });

  test('is not told between people who ignore each other, but the list keeps them', async () => {
    const [ana, ben] = await Promise.all([openPerson(), openPerson()]);
    perfil.ignores(ben, ana);
    await crush(ana, ben);
    await perfil.announcedCrushes();
    await crush(ben, ana);
    expect(await matches()).toEqual([]);
    expect((await perfil.getLists({ ownerId: ben })).crushIds).toEqual([ana]);
  });
});

describe('a teaser', () => {
  test('goes in the topic for its recipient, written as one line', async () => {
    const [from, to] = await Promise.all([newPerson(), openPerson()]);
    await perfil.announcedCrushes();
    const { outcome } = await perfil.sendTeaser({
      fromId: from,
      toId: to,
      text: '  How can someone so lovely\n be single?  ',
    });
    expect(outcome?.$case).toBe('queued');
    expect(await perfil.announcedCrushes()).toEqual([
      {
        $case: 'teaserSent',
        value: { fromId: from, toId: to, text: 'How can someone so lovely be single?' },
      },
    ]);
  });

  test('one a day to the same person; to someone else it still goes', async () => {
    const [from, to, other] = await Promise.all([newPerson(), openPerson(), openPerson()]);
    await perfil.sendTeaser({ fromId: from, toId: to, text: 'Hi!' });
    expect((await perfil.sendTeaser({ fromId: from, toId: to, text: 'Hi again' })).outcome).toEqual(
      { $case: 'denial', value: TeaserDenial.TEASER_DENIAL_TOO_SOON },
    );
    expect(
      (await perfil.sendTeaser({ fromId: from, toId: other, text: 'Hi!' })).outcome?.$case,
    ).toBe('queued');
  });

  test('sent many times at once, only one goes', async () => {
    const [from, to] = await Promise.all([newPerson(), openPerson()]);
    await perfil.announcedCrushes();
    const answers = await Promise.all(
      Array.from({ length: 8 }, () => perfil.sendTeaser({ fromId: from, toId: to, text: 'Hi!' })),
    );
    expect(answers.filter(({ outcome }) => outcome?.$case === 'queued')).toHaveLength(1);
    expect(await perfil.announcedCrushes()).toHaveLength(1);
  });

  test('is refused empty, too long, to oneself or to a closed profile', async () => {
    const [from, to, closed] = await Promise.all([newPerson(), openPerson(), newPerson()]);
    const denial = async (toId: string, text: string) =>
      (await perfil.sendTeaser({ fromId: from, toId, text })).outcome;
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
    perfil.ignores(to, from);
    await perfil.announcedCrushes();
    expect((await perfil.sendTeaser({ fromId: from, toId: to, text: 'Hi!' })).outcome?.$case).toBe(
      'queued',
    );
    expect(await perfil.announcedCrushes()).toEqual([]);
  });
});

test('an erased account leaves no list, match or teaser behind, on either side', async () => {
  const [ana, ben] = await Promise.all([openPerson(), openPerson()]);
  await crush(ana, ben);
  await crush(ben, ana);
  await perfil.sendTeaser({ fromId: ben, toId: ana, text: 'Hi!' });

  await perfil.deleteAccount(ana);
  await untilRead(async () => {
    const { rows } = await perfil.database.query<{ left: number }>(
      `SELECT (SELECT count(*) FROM crush_lists WHERE $1 IN (owner_id, person_id))
            + (SELECT count(*) FROM crush_matches WHERE $1 IN (low_id, high_id))
            + (SELECT count(*) FROM teasers WHERE $1 IN (from_id, to_id)) AS left`,
      [ana],
    );
    expect(Number(rows[0]?.left)).toBe(0);
  });
  expect(await perfil.getLists({ ownerId: ben })).toEqual({ crushIds: [], hotIds: [] });
});
