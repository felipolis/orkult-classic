import { status } from '@grpc/grpc-js';
import { Relation } from '@orkult/contracts/friends';
import { MAX_PHOTO_BYTES, MAX_STATUS_LENGTH, MIN_AGE } from '@orkult/contracts/people-rules';
import {
  Audience,
  CreateProfileDenial,
  Gender,
  type General,
  Relationship,
  SetPhotoDenial,
  SetStatusDenial,
  UpdateGeneralDenial,
} from '@orkult/contracts/profiles';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { LeftoversCleaner } from '../src/lifecycle/leftovers.cleaner.js';
import { startProfiles, type TestProfiles, untilRead } from './support/profiles.js';

const THIS_YEAR = new Date().getUTCFullYear();

let testProfiles: TestProfiles;
let lastId = 2000;

beforeAll(async () => {
  testProfiles = await startProfiles();
}, 180_000);

afterAll(() => testProfiles.stop());

beforeEach(async () => {
  testProfiles.relationIs(Relation.RELATION_NONE);
  await testProfiles.announced();
  await testProfiles.searchable();
});

/** Each key different, to see which one opens what. */
function filledIn(changes: Partial<General> = {}): General {
  return {
    firstName: 'Ana',
    lastName: 'Souza',
    gender: Gender.GENDER_FEMALE,
    relationship: Relationship.RELATIONSHIP_SINGLE,
    relationshipAudience: Audience.AUDIENCE_EVERYONE,
    birthDay: 29,
    birthMonth: 2,
    birthdayAudience: Audience.AUDIENCE_FRIENDS_OF_FRIENDS,
    birthYear: 1988,
    birthYearAudience: Audience.AUDIENCE_FRIENDS,
    city: 'Belo Horizonte',
    state: 'MG',
    country: 'BR',
    placeAudience: Audience.AUDIENCE_ONLY_ME,
    ...changes,
  };
}

async function newProfile(changes: Partial<General> = {}): Promise<string> {
  lastId += 1;
  const userId = String(lastId);
  const { outcome } = await testProfiles.createProfile({
    userId,
    general: filledIn(changes),
    acceptsTerms: true,
  });
  expect(outcome?.$case).toBe('created');
  return userId;
}

describe('making a profile', () => {
  test('announces the name, once, and a second try is refused', async () => {
    const userId = await newProfile();

    expect(await testProfiles.announced()).toEqual([
      {
        $case: 'named',
        value: { userId, firstName: 'Ana', lastName: 'Souza', country: 'BR', created: true },
      },
    ]);
    const again = await testProfiles.createProfile({
      userId,
      general: filledIn(),
      acceptsTerms: true,
    });
    expect(again.outcome).toEqual({
      $case: 'denial',
      value: CreateProfileDenial.CREATE_PROFILE_DENIAL_ALREADY_EXISTS,
    });
    expect(await testProfiles.announced()).toEqual([]);
  });

  test('whoever left cannot make one with a request that was still on its way', async () => {
    const userId = '9998';
    await testProfiles.deleteAccount(userId);
    await untilRead(async () => {
      const { rowCount } = await testProfiles.database.query(
        'SELECT FROM erased_users WHERE user_id = $1',
        [userId],
      );
      expect(rowCount).toBe(1);
    });

    const { outcome } = await testProfiles.createProfile({
      userId,
      general: filledIn(),
      acceptsTerms: true,
    });
    expect(outcome?.$case).toBe('denial');
    expect((await testProfiles.getProfile({ ownerId: userId })).profile).toBeUndefined();
  });

  test(`only from ${MIN_AGE} years on`, async () => {
    const birthYear = THIS_YEAR - MIN_AGE + 1;
    const { outcome } = await testProfiles.createProfile({
      userId: '9999',
      general: filledIn({ birthYear, birthMonth: 1, birthDay: 1 }),
      acceptsTerms: true,
    });

    expect(outcome).toEqual({
      $case: 'denial',
      value: CreateProfileDenial.CREATE_PROFILE_DENIAL_TOO_YOUNG,
    });
  });

  test.each([
    ['the terms not accepted', { acceptsTerms: false }],
    ['a day that does not exist', { general: filledIn({ birthDay: 29, birthYear: 1989 }) }],
    ['a country that does not exist', { general: filledIn({ country: 'XX' }) }],
    ['an empty name', { general: filledIn({ firstName: '   ' }) }],
    ['an answer not in the list', { general: filledIn({ relationship: 99 as Relationship }) }],
  ])('refuses %s', async (_, changes) => {
    await expect(
      testProfiles.createProfile({
        userId: '9998',
        general: filledIn(),
        acceptsTerms: true,
        ...changes,
      }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test('two tries at once make one profile and one announcement', async () => {
    lastId += 1;
    const userId = String(lastId);
    const tries = Array.from({ length: 10 }, () =>
      testProfiles.createProfile({ userId, general: filledIn(), acceptsTerms: true }),
    );

    const outcomes = await Promise.all(tries);
    expect(outcomes.filter(({ outcome }) => outcome?.$case === 'created')).toHaveLength(1);
    expect(await testProfiles.announced()).toHaveLength(1);
  });
});

describe('seeing a profile', () => {
  test.each([
    [Relation.RELATION_NONE, ['relationship']],
    [Relation.RELATION_FRIEND_OF_FRIEND, ['relationship', 'birthday']],
    [Relation.RELATION_FRIEND, ['relationship', 'birthday', 'age']],
  ])('someone whose relation is %i sees only what the keys open', async (relation, shown) => {
    const ownerId = await newProfile();
    testProfiles.relationIs(relation);

    const { profile } = await testProfiles.getProfile({ ownerId, viewerId: '1' });

    expect(profile?.card).toMatchObject({ firstName: 'Ana', lastName: 'Souza' });
    expect(profile?.gender).toBe(Gender.GENDER_FEMALE);
    expect(profile?.relationship !== undefined).toBe(shown.includes('relationship'));
    expect(profile?.birthDay !== undefined).toBe(shown.includes('birthday'));
    expect(profile?.age !== undefined).toBe(shown.includes('age'));
    expect(profile?.city).toBeUndefined();
    expect(profile?.own).toBeUndefined();
  });

  test('the owner sees everything, and also as each audience would', async () => {
    const ownerId = await newProfile();

    const own = await testProfiles.getProfile({ ownerId, viewerId: ownerId });
    expect(own.profile).toMatchObject({
      city: 'Belo Horizonte',
      own: { placeAudience: Audience.AUDIENCE_ONLY_ME },
    });

    const asFriends = await testProfiles.getProfile({
      ownerId,
      viewerId: ownerId,
      seenAs: Audience.AUDIENCE_FRIENDS,
    });
    expect(asFriends.profile?.city).toBeUndefined();
    expect(asFriends.profile?.age).toBeDefined();
    expect(asFriends.profile?.own).toBeUndefined();
  });

  test('nobody else may look through the eyes of an audience', async () => {
    const ownerId = await newProfile();

    await expect(
      testProfiles.getProfile({ ownerId, viewerId: '1', seenAs: Audience.AUDIENCE_ONLY_ME }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test('a visitor not logged in sees what everyone sees', async () => {
    const ownerId = await newProfile();
    testProfiles.relationIs(Relation.RELATION_FRIEND);

    const { profile } = await testProfiles.getProfile({ ownerId });

    expect(profile?.relationship).toBeDefined();
    expect(profile?.birthDay).toBeUndefined();
  });

  test('cards come in the order asked, without whoever has no profile', async () => {
    const [first, second] = [await newProfile({ firstName: 'Bia' }), await newProfile()];

    const { cards } = await testProfiles.getCards({ userIds: [second, '1', first] });

    expect(cards.map(({ userId }) => userId)).toEqual([second, first]);
  });
});

describe('upcoming birthdays', () => {
  test('of friends, the nearest first, from today for 30 days, past the end of the year', async () => {
    const born = (
      birthMonth: number,
      birthDay: number,
      birthdayAudience = Audience.AUDIENCE_FRIENDS,
    ) => newProfile({ birthMonth, birthDay, birthdayAudience });
    const [inJanuary, today, onlyMe, tomorrow, tooFar, lastDay] = [
      await born(1, 5),
      await born(12, 20),
      await born(12, 21, Audience.AUDIENCE_ONLY_ME),
      await born(12, 21),
      await born(2, 1),
      await born(12, 31),
    ];
    const stranger = await born(12, 22);
    const viewer = '91';
    testProfiles.friendsAre(viewer, [inJanuary, today, onlyMe, tomorrow, tooFar, lastDay]);

    const { birthdays } = await testProfiles.upcomingBirthdays({
      viewerId: viewer,
      month: 12,
      day: 20,
    });

    expect(birthdays).toEqual([
      { userId: today, month: 12, day: 20 },
      { userId: tomorrow, month: 12, day: 21 },
      { userId: lastDay, month: 12, day: 31 },
      { userId: inJanuary, month: 1, day: 5 },
    ]);
    expect(birthdays.map(({ userId }) => userId)).not.toContain(stranger);
    expect(
      (await testProfiles.upcomingBirthdays({ viewerId: '92', month: 12, day: 20 })).birthdays,
    ).toEqual([]);
  });
});

describe('changing a profile', () => {
  test('a new name is announced; the same name is not', async () => {
    const userId = await newProfile();
    await testProfiles.announced();

    await testProfiles.updateGeneral({ userId, general: filledIn({ city: 'Recife' }) });
    expect(await testProfiles.announced()).toEqual([]);
    await testProfiles.updateGeneral({ userId, general: filledIn({ lastName: 'Lima' }) });
    expect(await testProfiles.announced()).toEqual([
      {
        $case: 'named',
        value: { userId, firstName: 'Ana', lastName: 'Lima', country: 'BR', created: false },
      },
    ]);
  });

  test('is refused without a profile, or too young', async () => {
    const userId = await newProfile();

    expect(
      (await testProfiles.updateGeneral({ userId: '9997', general: filledIn() })).outcome,
    ).toEqual({
      $case: 'denial',
      value: UpdateGeneralDenial.UPDATE_GENERAL_DENIAL_NO_PROFILE,
    });
    const young = filledIn({ birthYear: THIS_YEAR - 1, birthDay: 1 });
    expect((await testProfiles.updateGeneral({ userId, general: young })).outcome).toEqual({
      $case: 'denial',
      value: UpdateGeneralDenial.UPDATE_GENERAL_DENIAL_TOO_YOUNG,
    });
  });
});

describe('what the search may know', () => {
  test('goes out whole after each change, with a larger version, and only what everyone sees', async () => {
    const userId = await newProfile({
      placeAudience: Audience.AUDIENCE_EVERYONE,
      birthYearAudience: Audience.AUDIENCE_EVERYONE,
    });
    const [created] = await testProfiles.searchable();
    expect(created).toEqual({
      userId,
      version: expect.any(Number),
      firstName: 'Ana',
      lastName: 'Souza',
      gender: 'female',
      relationship: 'single',
      birthYear: 1988,
      city: 'Belo Horizonte',
      state: 'MG',
      country: 'BR',
      languages: [],
      unsafe: false,
    });

    await testProfiles.updateGeneral({
      userId,
      general: filledIn({ relationshipAudience: Audience.AUDIENCE_FRIENDS }),
    });
    const [changed] = await testProfiles.searchable();
    expect(changed?.version).toBeGreaterThan(created?.version ?? 0);
    expect(changed?.relationship).toBeUndefined();
    expect(changed?.city).toBeUndefined();
  });

  test('the filters of the social and general tabs, when everyone sees them', async () => {
    const userId = await newProfile();
    await testProfiles.updateFields({
      userId,
      tab: 'social',
      fields: [
        { name: 'children', values: ['no'] },
        { name: 'sexualOrientation', values: ['straight'] },
      ],
      keys: [{ key: 'sexualOrientation', audience: Audience.AUDIENCE_FRIENDS }],
    });
    await testProfiles.updateFields({
      userId,
      tab: 'general',
      fields: [{ name: 'languages', values: ['pt-BR', 'en-US'] }],
      keys: [{ key: 'wishlist', audience: Audience.AUDIENCE_FRIENDS }],
    });
    const [social, general] = (await testProfiles.searchable()).slice(-2);
    expect(social).toMatchObject({ children: 'no' });
    expect(social?.sexualOrientation).toBeUndefined();
    expect(general?.languages.toSorted()).toEqual(['en-US', 'pt-BR']);

    // A tab the search has nothing to do with sends nothing.
    await testProfiles.updateFields({ userId, tab: 'personal', fields: [], keys: [] });
    expect(await testProfiles.searchable()).toEqual([]);
  });

  test('every profile, in pages in order of id, for building the index again', async () => {
    const first = await newProfile();
    const second = await newProfile();
    const { profiles } = await testProfiles.listSearchable({ afterUserId: first, limit: 1 });
    expect(profiles.map(({ userId }) => userId)).toEqual([second]);
  });
});

describe('status', () => {
  test('everyone who sees the profile sees it, drawn with its styles and smileys', async () => {
    const userId = await newProfile();
    await testProfiles.announced();

    const { outcome } = await testProfiles.setStatus({
      userId,
      text: '  [b]aprovada[/b] <i>!</i> [:D] ',
    });
    const expected = {
      text: '[b]aprovada[/b] <i>!</i> [:D]',
      html: '<b>aprovada</b> &lt;i&gt;!&lt;/i&gt; <img class="smiley" src="/img/smileys/grin.png" alt="[:D]" />',
    };
    expect(outcome).toEqual({ $case: 'kept', value: { status: expected } });
    const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: '9990' });
    expect(profile?.status).toEqual(expected);
    expect(await testProfiles.announced()).toEqual([
      { $case: 'statusSet', value: { userId, text: expected.text } },
    ]);
  });

  test('a new one takes the place of the old, and an empty one takes it away', async () => {
    const userId = await newProfile();
    await testProfiles.announced();
    await testProfiles.setStatus({ userId, text: 'primeiro' });
    await testProfiles.setStatus({ userId, text: 'segundo' });
    expect((await testProfiles.getProfile({ ownerId: userId })).profile?.status?.text).toBe(
      'segundo',
    );

    expect((await testProfiles.setStatus({ userId, text: '   ' })).outcome).toEqual({
      $case: 'kept',
      value: {},
    });
    expect((await testProfiles.getProfile({ ownerId: userId })).profile?.status).toBeUndefined();
    expect((await testProfiles.announced()).map((event) => event?.$case)).toEqual([
      'statusSet',
      'statusSet',
      'statusSet',
    ]);
  });

  test('the same line saved again, or no status taken away, is no news for friends', async () => {
    const userId = await newProfile();
    await testProfiles.announced();
    await testProfiles.setStatus({ userId, text: '   ' });
    await testProfiles.setStatus({ userId, text: 'na praia' });
    await testProfiles.setStatus({ userId, text: ' na praia ' });
    expect((await testProfiles.setStatus({ userId, text: 'na praia' })).outcome).toMatchObject({
      $case: 'kept',
      value: { status: { text: 'na praia' } },
    });
    expect(await testProfiles.announced()).toEqual([
      { $case: 'statusSet', value: { userId, text: 'na praia' } },
    ]);
  });

  test(`up to ${MAX_STATUS_LENGTH} characters, and only with a profile`, async () => {
    const userId = await newProfile();
    const fits = 'a'.repeat(MAX_STATUS_LENGTH);
    expect((await testProfiles.setStatus({ userId, text: fits })).outcome?.$case).toBe('kept');
    expect((await testProfiles.setStatus({ userId, text: `${fits}a` })).outcome).toEqual({
      $case: 'denial',
      value: SetStatusDenial.SET_STATUS_DENIAL_TOO_LONG,
    });
    expect((await testProfiles.setStatus({ userId: '9996', text: 'oi' })).outcome).toEqual({
      $case: 'denial',
      value: SetStatusDenial.SET_STATUS_DENIAL_NO_PROFILE,
    });
  });

  test('a status set while the profile is erased does not outlive it', async () => {
    const userId = await newProfile();
    await Promise.all([
      testProfiles.deleteAccount(userId),
      ...Array.from({ length: 10 }, (_, index) =>
        testProfiles.setStatus({ userId, text: `status ${index}` }),
      ),
    ]);
    await untilRead(async () => {
      expect((await testProfiles.getProfile({ ownerId: userId })).profile).toBeUndefined();
      const { rows } = await testProfiles.database.query('SELECT FROM status WHERE user_id = $1', [
        userId,
      ]);
      expect(rows).toEqual([]);
    });
  });
});

describe('denunciar abuso', () => {
  test('the report goes to the staff with the name, the "quem sou eu" and the photo as they are now', async () => {
    const [reporter, owner] = [await newProfile(), await newProfile({ firstName: 'Fake' })];
    await setPhoto(owner);
    await testProfiles.updateFields({
      userId: owner,
      tab: 'general',
      fields: [{ name: 'aboutMe', values: ['sou de verdade'] }],
      keys: [{ key: 'wishlist', audience: Audience.AUDIENCE_FRIENDS }],
    });
    await testProfiles.announcedReports();

    const { reported } = await testProfiles.reportProfile({
      reporterId: reporter,
      profileId: owner,
      reason: Reason.REASON_FAKE,
      details: 'não é a pessoa',
    });

    expect(reported).toBe(true);
    const [sent, ...more] = await testProfiles.announcedReports();
    expect(more).toEqual([]);
    const kind = ContentKind.CONTENT_KIND_PROFILE;
    expect(sent).toMatchObject({
      key: `${kind}:${owner}`,
      report: {
        content: { kind, id: owner, authorId: owner },
        reporterId: reporter,
        reason: Reason.REASON_FAKE,
        details: 'não é a pessoa',
        evidence: { title: 'Fake Souza', text: 'sou de verdade' },
        genuineProfileId: '',
      },
    });
    expect(await sharp(sent?.report.evidence?.image).metadata()).toMatchObject({ width: 200 });
  });

  test('"está fingindo ser eu" names the reporter as the true profile', async () => {
    const [reporter, owner] = [await newProfile(), await newProfile()];
    await testProfiles.announcedReports();

    await testProfiles.reportProfile({
      reporterId: reporter,
      profileId: owner,
      reason: Reason.REASON_IMPERSONATION,
      details: '',
    });

    const [sent] = await testProfiles.announcedReports();
    expect(sent?.report.genuineProfileId).toBe(reporter);
  });

  test('not your own profile, not one that is gone, and only the reasons of a profile', async () => {
    const userId = await newProfile();
    const report = (profileId: string, reason = Reason.REASON_OFFENSIVE) =>
      testProfiles.reportProfile({ reporterId: userId, profileId, reason, details: '' });

    expect((await report(userId)).reported).toBe(false);
    expect((await report('999999')).reported).toBe(false);
    await expect(report(await newProfile(), Reason.REASON_SPAM)).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });
});

describe('what the staff decide', () => {
  test('a profile marked unsafe says so on its card, and the search learns it', async () => {
    const userId = await newProfile();
    await testProfiles.searchable();
    const content = {
      kind: ContentKind.CONTENT_KIND_PROFILE,
      id: userId,
      authorId: userId,
      placeId: '',
    };

    await testProfiles.staffSay({ $case: 'marked', value: { content, unsafe: true } });

    await untilRead(async () => {
      expect((await testProfiles.getCards({ userIds: [userId] })).cards[0]?.unsafe).toBe(true);
    });
    expect((await testProfiles.searchable()).map(({ unsafe }) => unsafe)).toEqual([true]);
    expect((await testProfiles.getProfile({ ownerId: userId })).profile?.card?.unsafe).toBe(true);
  });

  test('a removed account shows to nobody, and leaves the search', async () => {
    const [removed, friend] = [await newProfile(), await newProfile()];
    testProfiles.friendsAre(friend, [removed]);

    await testProfiles.removeAccount(removed);

    await untilRead(async () => {
      expect((await testProfiles.getProfile({ ownerId: removed })).profile).toBeUndefined();
    });
    expect(
      (await testProfiles.getCards({ userIds: [removed, friend] })).cards.map(
        ({ userId }) => userId,
      ),
    ).toEqual([friend]);
    expect(
      (await testProfiles.listSearchable({ afterUserId: '', limit: 1_000 })).profiles.map(
        ({ userId }) => userId,
      ),
    ).not.toContain(removed);
  });
});

describe('photos', () => {
  test('a photo is kept in two sizes, as JPEG without what the camera wrote', async () => {
    const userId = await newProfile();
    const image = await picture('png', 900, 600, { withExif: true });

    const { outcome } = await testProfiles.setPhoto({ userId, image });

    expect(outcome?.$case).toBe('card');
    const card = outcome?.$case === 'card' ? outcome.value : undefined;
    for (const [path, side] of [
      [card?.photo, 200],
      [card?.smallPhoto, 80],
    ] as const) {
      const response = await testProfiles.photo(path ?? '');
      expect(response.status).toBe(200);
      const stored = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
      expect(stored).toMatchObject({ format: 'jpeg', width: side });
      expect(stored.exif).toBeUndefined();
    }
  });

  test('the old photo goes away once the cleaner passes, and the new one stays', async () => {
    const userId = await newProfile();
    const first = await setPhoto(userId);
    const second = await setPhoto(userId);

    await testProfiles.service.get(LeftoversCleaner).clean();

    expect((await testProfiles.photo(first)).status).toBe(404);
    expect((await testProfiles.photo(second)).status).toBe(200);
  });

  test('removing it, or leaving Orkult, takes it away', async () => {
    const [stays, leaves] = [await newProfile(), await newProfile()];
    const removed = await setPhoto(stays);
    const erased = await setPhoto(leaves);

    await testProfiles.removePhoto({ userId: stays });
    await testProfiles.deleteAccount(leaves);
    await untilRead(async () => {
      expect((await testProfiles.getProfile({ ownerId: leaves })).profile).toBeUndefined();
    });
    await testProfiles.service.get(LeftoversCleaner).clean();

    expect((await testProfiles.getCards({ userIds: [stays] })).cards[0]?.photo).toBeUndefined();
    expect((await testProfiles.photo(removed)).status).toBe(404);
    expect((await testProfiles.photo(erased)).status).toBe(404);
  });

  test.each([
    [
      'too big',
      async () => Buffer.alloc(MAX_PHOTO_BYTES + 1),
      SetPhotoDenial.SET_PHOTO_DENIAL_TOO_BIG,
    ],
    [
      'not a picture',
      async () => Buffer.from('<svg></svg>'),
      SetPhotoDenial.SET_PHOTO_DENIAL_NOT_A_PHOTO,
    ],
    ['a WebP', () => picture('webp', 50, 50), SetPhotoDenial.SET_PHOTO_DENIAL_NOT_A_PHOTO],
  ])('a file %s is refused', async (_, image, denial) => {
    const userId = await newProfile();

    expect((await testProfiles.setPhoto({ userId, image: await image() })).outcome).toEqual({
      $case: 'denial',
      value: denial,
    });
  });

  test('many photos at once leave one, and every other one is cleaned', async () => {
    const userId = await newProfile();
    await Promise.all(Array.from({ length: 8 }, () => setPhoto(userId)));

    await testProfiles.service.get(LeftoversCleaner).clean();

    const { rows } = await testProfiles.database.query(
      'SELECT count(*)::int AS waiting FROM old_photos',
    );
    expect(rows[0]).toEqual({ waiting: 0 });
    const kept = (await testProfiles.getCards({ userIds: [userId] })).cards[0]?.photo ?? '';
    expect((await testProfiles.photo(kept)).status).toBe(200);
  });

  test('a photo for someone without a profile is not kept', async () => {
    expect(
      (await testProfiles.setPhoto({ userId: '9996', image: await picture('jpeg', 50, 50) }))
        .outcome,
    ).toEqual({ $case: 'denial', value: SetPhotoDenial.SET_PHOTO_DENIAL_NO_PROFILE });
    await testProfiles.service.get(LeftoversCleaner).clean();
    const { rows } = await testProfiles.database.query(
      'SELECT count(*)::int AS waiting FROM old_photos',
    );
    expect(rows[0]).toEqual({ waiting: 0 });
  });
});

test('when Amigos does not answer, a visitor sees what everyone sees', async () => {
  const ownerId = await newProfile();
  testProfiles.relationIs(Relation.RELATION_FRIEND);
  await testProfiles.fakeFriends.stop();

  const { profile } = await testProfiles.getProfile({ ownerId, viewerId: '1' });

  expect(profile?.relationship).toBeDefined();
  expect(profile?.birthDay).toBeUndefined();
});

async function setPhoto(userId: string): Promise<string> {
  const { outcome } = await testProfiles.setPhoto({
    userId,
    image: await picture('jpeg', 300, 300),
  });
  if (outcome?.$case !== 'card' || !outcome.value.photo) throw new Error('The photo was refused');
  return outcome.value.photo;
}

/** A picture of one color, in this format. */
function picture(
  format: 'png' | 'jpeg' | 'webp',
  width: number,
  height: number,
  { withExif = false } = {},
): Promise<Buffer> {
  const image = sharp({ create: { width, height, channels: 3, background: '#e8eefa' } });
  const tagged = withExif ? image.withExif({ IFD0: { Make: 'Câmera de teste' } }) : image;
  return tagged.toFormat(format).toBuffer();
}
