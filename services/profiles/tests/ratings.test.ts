import { status } from '@grpc/grpc-js';
import { Relation } from '@orkult/contracts/friends';
import { KARMA_SHOWN_FROM } from '@orkult/contracts/people-rules';
import { RatingDenial } from '@orkult/contracts/profiles';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { newPerson as makePerson } from './support/people.js';
import { startProfiles, type TestProfiles, untilRead } from './support/profiles.js';

let testProfiles: TestProfiles;

beforeAll(async () => {
  testProfiles = await startProfiles();
}, 180_000);

afterAll(() => testProfiles.stop());

beforeEach(() => {
  testProfiles.relationIs(Relation.RELATION_FRIEND);
});

const newPerson = () => makePerson(testProfiles);

async function shown(userId: string) {
  const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: userId });
  return { fans: profile?.fans, karma: profile?.karma };
}

const NOT_FRIENDS = { $case: 'denial', value: RatingDenial.RATING_DENIAL_NOT_FRIENDS };

describe('fans', () => {
  test('someone ignored becomes a fan, and the idol is not told', async () => {
    const [idol, fan] = [await newPerson(), await newPerson()];
    testProfiles.ignores(idol, fan);
    await testProfiles.announced();
    await testProfiles.setFan({ fanId: fan, idolId: idol, fan: true });
    expect((await shown(idol)).fans).toBe(1);
    expect((await testProfiles.announced()).filter((event) => event?.$case === 'fanAdded')).toEqual(
      [],
    );
  });

  test('a friend becomes a fan once, however many times they click, and can stop', async () => {
    const [idol, fan] = [await newPerson(), await newPerson()];

    await testProfiles.announced();
    await Promise.all(
      Array.from({ length: 10 }, () =>
        testProfiles.setFan({ fanId: fan, idolId: idol, fan: true }),
      ),
    );
    expect((await testProfiles.announced()).filter((event) => event?.$case === 'fanAdded')).toEqual(
      [{ $case: 'fanAdded', value: { fanId: fan, idolId: idol } }],
    );
    expect((await shown(idol)).fans).toBe(1);
    expect((await testProfiles.getGiven({ raterId: fan, userIds: [idol] })).given[0]?.fan).toBe(
      true,
    );

    await testProfiles.setFan({ fanId: fan, idolId: idol, fan: false });
    await testProfiles.setFan({ fanId: fan, idolId: idol, fan: false });
    expect((await shown(idol)).fans).toBe(0);
  });

  test('only of a friend, and never of oneself', async () => {
    const [idol, stranger] = [await newPerson(), await newPerson()];
    expect((await testProfiles.setFan({ fanId: idol, idolId: idol, fan: true })).outcome).toEqual(
      NOT_FRIENDS,
    );
    testProfiles.relationIs(Relation.RELATION_FRIEND_OF_FRIEND);
    expect(
      (await testProfiles.setFan({ fanId: stranger, idolId: idol, fan: true })).outcome,
    ).toEqual(NOT_FRIENDS);
    expect((await shown(idol)).fans).toBe(0);
  });

  test('without an answer from Amigos, nothing changes and the call fails', async () => {
    const [idol, fan] = [await newPerson(), await newPerson()];
    testProfiles.amigosDown(true);
    try {
      await expect(testProfiles.setFan({ fanId: fan, idolId: idol, fan: true })).rejects.toThrow();
    } finally {
      testProfiles.amigosDown(false);
    }
    expect((await shown(idol)).fans).toBe(0);
  });
});

describe('karma', () => {
  test(`shows only from ${KARMA_SHOWN_FROM} raters on, as the average of each category`, async () => {
    const rated = await newPerson();
    const raters = [await newPerson(), await newPerson(), await newPerson()];

    await testProfiles.rate({
      raterId: raters[0] as string,
      ratedId: rated,
      trusty: 3,
      cool: 3,
      sexy: 0,
    });
    await testProfiles.rate({
      raterId: raters[1] as string,
      ratedId: rated,
      trusty: 3,
      cool: 0,
      sexy: 1,
    });
    expect((await shown(rated)).karma).toBeUndefined();

    await testProfiles.rate({
      raterId: raters[2] as string,
      ratedId: rated,
      trusty: 0,
      cool: 3,
      sexy: 2,
    });
    expect((await shown(rated)).karma).toEqual({ trusty: 67, cool: 67, sexy: 33 });

    // A change replaces the old rating; nothing at all takes the rater away.
    await testProfiles.rate({
      raterId: raters[2] as string,
      ratedId: rated,
      trusty: 3,
      cool: 3,
      sexy: 3,
    });
    expect((await shown(rated)).karma).toEqual({ trusty: 100, cool: 67, sexy: 44 });
    await testProfiles.rate({
      raterId: raters[2] as string,
      ratedId: rated,
      trusty: 0,
      cool: 0,
      sexy: 0,
    });
    expect((await shown(rated)).karma).toBeUndefined();
    expect(
      (
        await testProfiles.getGiven({
          raterId: raters[0] as string,
          userIds: [rated, raters[1] as string],
        })
      ).given,
    ).toEqual([
      { userId: rated, fan: false, trusty: 3, cool: 3, sexy: 0 },
      { userId: raters[1], fan: false, trusty: 0, cool: 0, sexy: 0 },
    ]);
  });

  test('more than 3 in a category is a malformed call', async () => {
    const [rated, rater] = [await newPerson(), await newPerson()];
    await expect(
      testProfiles.rate({ raterId: rater, ratedId: rated, trusty: 4, cool: 0, sexy: 0 }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test('many raters at once, each changing their mind, leave totals that match the ratings', async () => {
    const rated = await newPerson();
    const raters = await Promise.all(Array.from({ length: 8 }, () => newPerson()));
    await Promise.all(
      raters.flatMap((raterId) =>
        [1, 2, 3].map((score) =>
          testProfiles.rate({ raterId, ratedId: rated, trusty: score, cool: 3 - score, sexy: 1 }),
        ),
      ),
    );
    const { rows } = await testProfiles.database.query(
      `SELECT count(*)::int AS raters, sum(trusty)::int AS trusty, sum(cool)::int AS cool,
              sum(sexy)::int AS sexy
       FROM ratings WHERE rated_id = $1`,
      [rated],
    );
    const { rows: totals } = await testProfiles.database.query(
      'SELECT raters, trusty, cool, sexy FROM rating_totals WHERE user_id = $1',
      [rated],
    );
    expect(totals[0]).toEqual(rows[0]);
    expect(rows[0].raters).toBe(8);
  });
});

describe('when the friendship ends', () => {
  test('what each gave the other goes, and nothing new is taken until they are friends again', async () => {
    const [a, b] = [await newPerson(), await newPerson()];
    await testProfiles.setFan({ fanId: a, idolId: b, fan: true });
    await testProfiles.setFan({ fanId: b, idolId: a, fan: true });
    await testProfiles.rate({ raterId: a, ratedId: b, trusty: 2, cool: 2, sexy: 2 });

    await testProfiles.friendsSay({ $case: 'removed', value: { userId: b, friendId: a } });
    await untilRead(async () => {
      expect(await shown(a)).toEqual({ fans: 0, karma: undefined });
      expect(await shown(b)).toEqual({ fans: 0, karma: undefined });
    });
    const { rows } = await testProfiles.database.query('SELECT FROM ratings WHERE rated_id = $1', [
      b,
    ]);
    expect(rows).toEqual([]);

    // Amigos may still answer "friends" for a moment; the news that came is what counts.
    expect((await testProfiles.setFan({ fanId: a, idolId: b, fan: true })).outcome).toEqual(
      NOT_FRIENDS,
    );

    await testProfiles.friendsSay({ $case: 'created', value: { requesterId: a, accepterId: b } });
    await untilRead(async () => {
      expect((await testProfiles.setFan({ fanId: a, idolId: b, fan: true })).outcome?.$case).toBe(
        'set',
      );
    });
    expect((await shown(b)).fans).toBe(1);
  });
});

describe('leaving Orkult', () => {
  test('takes away what the person gave others, and what they received', async () => {
    const [leaving, friend] = [await newPerson(), await newPerson()];
    await testProfiles.setFan({ fanId: leaving, idolId: friend, fan: true });
    await testProfiles.setFan({ fanId: friend, idolId: leaving, fan: true });
    await testProfiles.rate({ raterId: leaving, ratedId: friend, trusty: 1, cool: 1, sexy: 1 });
    await testProfiles.rate({ raterId: friend, ratedId: leaving, trusty: 1, cool: 1, sexy: 1 });

    await testProfiles.deleteAccount(leaving);
    await untilRead(async () => {
      expect((await testProfiles.getProfile({ ownerId: leaving })).profile).toBeUndefined();
    });
    expect(await shown(friend)).toEqual({ fans: 0, karma: undefined });
    for (const table of ['fans', 'ratings']) {
      const { rows } = await testProfiles.database.query(
        `SELECT FROM ${table} WHERE ${table === 'fans' ? 'idol_id' : 'rated_id'} = $1`,
        [leaving],
      );
      expect(rows).toEqual([]);
    }
    const { rows } = await testProfiles.database.query(
      'SELECT FROM rating_totals WHERE user_id = $1',
      [leaving],
    );
    expect(rows).toEqual([]);
  });

  test('a fan clicked while the profile is erased does not outlive it', async () => {
    const [leaving, friend] = [await newPerson(), await newPerson()];
    await Promise.all([
      testProfiles.deleteAccount(leaving),
      ...Array.from({ length: 10 }, () =>
        testProfiles.setFan({ fanId: friend, idolId: leaving, fan: true }),
      ),
    ]);
    await untilRead(async () => {
      expect((await testProfiles.getProfile({ ownerId: leaving })).profile).toBeUndefined();
    });
    const { rows } = await testProfiles.database.query(
      'SELECT FROM fans WHERE idol_id = $1 UNION ALL SELECT FROM rating_totals WHERE user_id = $1',
      [leaving],
    );
    expect(rows).toEqual([]);
  });
});
