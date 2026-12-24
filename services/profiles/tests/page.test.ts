import { status } from '@grpc/grpc-js';
import { Relation } from '@orkult/contracts/friends';
import { FANS_PER_PAGE } from '@orkult/contracts/people-rules';
import { Audience } from '@orkult/contracts/profiles';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { newPerson as makePerson } from './support/people.js';
import { startProfiles, type TestProfiles } from './support/profiles.js';

let testProfiles: TestProfiles;

beforeAll(async () => {
  testProfiles = await startProfiles();
}, 180_000);

afterAll(() => testProfiles.stop());

beforeEach(() => {
  testProfiles.relationIs(Relation.RELATION_FRIEND);
});

const newPerson = () => makePerson(testProfiles);

async function seen(ownerId: string, viewerId = '1') {
  const { profile } = await testProfiles.getProfile({ ownerId, viewerId });
  return profile;
}

/** Someone with a line under the name, a fan, "quem sou eu", languages and children. */
async function filledPerson(): Promise<string> {
  const [userId, fan] = [await newPerson(), await newPerson()];
  await testProfiles.setFan({ fanId: fan, idolId: userId, fan: true });
  await testProfiles.setStatus({ userId, text: 'de férias' });
  await testProfiles.updateFields({
    userId,
    tab: 'general',
    fields: [
      { name: 'aboutMe', values: ['gosto de café'] },
      { name: 'languages', values: ['pt-BR'] },
    ],
    keys: [{ key: 'wishlist', audience: Audience.AUDIENCE_EVERYONE }],
  });
  return userId;
}

describe('who sees the whole profile', () => {
  test('whoever is outside sees only what is always public', async () => {
    const userId = await filledPerson();
    testProfiles.relationIs(Relation.RELATION_NONE);
    expect(await seen(userId)).toMatchObject({ reduced: false, fans: 1 });

    await testProfiles.updatePage({ userId, audience: Audience.AUDIENCE_FRIENDS_OF_FRIENDS });

    const reduced = await seen(userId);
    expect(reduced).toMatchObject({
      reduced: true,
      fans: 0,
      age: expect.any(Number),
      country: 'BR',
    });
    expect(reduced?.fields).toEqual([{ name: 'aboutMe', values: ['gosto de café'] }]);
    expect(reduced?.status).toBeUndefined();
    expect(reduced?.page).toBeUndefined();

    testProfiles.relationIs(Relation.RELATION_FRIEND_OF_FRIEND);
    expect(await seen(userId)).toMatchObject({ reduced: false, fans: 1 });
    // The owner sees it all, and may look through the eyes of a stranger.
    expect(await seen(userId, userId)).toMatchObject({ reduced: false });
    const { profile } = await testProfiles.getProfile({
      ownerId: userId,
      viewerId: userId,
      seenAs: Audience.AUDIENCE_EVERYONE,
    });
    expect(profile?.reduced).toBe(true);
  });

  test('without Amigos, a restricted profile shows less, never more', async () => {
    const userId = await filledPerson();
    await testProfiles.updatePage({ userId, audience: Audience.AUDIENCE_FRIENDS });
    testProfiles.amigosDown(true);
    const profile = await seen(userId);
    testProfiles.amigosDown(false);
    expect(profile?.reduced).toBe(true);
  });

  test('the search forgets the filters of a restricted profile, and learns them again', async () => {
    const userId = await filledPerson();
    await testProfiles.searchable();
    const now = async () =>
      (await testProfiles.searchable()).filter((each) => each.userId === userId);

    await testProfiles.updatePage({ userId, audience: Audience.AUDIENCE_FRIENDS });
    expect(await now()).toMatchObject([{ languages: [], country: 'BR' }]);
    await testProfiles.updatePage({ userId, audience: Audience.AUDIENCE_EVERYONE });
    expect(await now()).toMatchObject([{ languages: ['pt-BR'] }]);
  });

  test('never only its owner', async () => {
    const userId = await newPerson();
    await expect(
      testProfiles.updatePage({ userId, audience: Audience.AUDIENCE_ONLY_ME }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});

const APP_BOX = 'app-448ff2fd-36c6-4659-ae0e-48659b03f686';

describe('the boxes of the page', () => {
  test('each setting changes alone, and only the owner learns the private ones', async () => {
    const userId = await newPerson();
    expect((await seen(userId, userId))?.page).toEqual({
      showsPhotos: true,
      showsVideos: true,
      boxes: [],
      ownAudience: Audience.AUDIENCE_EVERYONE,
      ownBirthdayReminders: true,
    });

    await Promise.all([
      testProfiles.updatePage({ userId, showsVideos: false }),
      testProfiles.updatePage({ userId, birthdayReminders: false }),
      testProfiles.updatePage({ userId, order: { boxes: ['testimonials', APP_BOX, 'photos'] } }),
    ]);

    expect((await seen(userId, userId))?.page).toMatchObject({
      showsPhotos: true,
      showsVideos: false,
      ownBirthdayReminders: false,
    });
    expect((await seen(userId))?.page).toEqual({
      showsPhotos: true,
      showsVideos: false,
      boxes: ['testimonials', APP_BOX, 'photos'],
    });
  });

  test.each([
    ['one that does not exist', ['friends']],
    ['the same one twice', ['photos', 'photos']],
  ])('an order with %s is refused', async (_, boxes) => {
    const userId = await newPerson();
    await expect(testProfiles.updatePage({ userId, order: { boxes } })).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });
});

describe('the list of fans', () => {
  test('the newest first, a page at a time, and nobody for whoever is outside', async () => {
    const idol = await newPerson();
    const fans: string[] = [];
    for (let count = 0; count < FANS_PER_PAGE + 1; count += 1) {
      const fan = await newPerson();
      await testProfiles.setFan({ fanId: fan, idolId: idol, fan: true });
      fans.unshift(fan);
    }
    const list = (page: number) => testProfiles.listFans({ idolId: idol, viewerId: '1', page });

    expect(await list(1)).toEqual({
      fanIds: fans.slice(0, FANS_PER_PAGE),
      total: FANS_PER_PAGE + 1,
    });
    expect((await list(2)).fanIds).toEqual(fans.slice(FANS_PER_PAGE));

    await testProfiles.updatePage({ userId: idol, audience: Audience.AUDIENCE_FRIENDS });
    testProfiles.relationIs(Relation.RELATION_NONE);
    expect(await list(1)).toEqual({ fanIds: [], total: 0 });
  });
});

describe('"cortar foto"', () => {
  /** Left half red, right half blue. */
  const halves = () =>
    sharp({ create: { width: 400, height: 200, channels: 3, background: '#ff0000' } })
      .composite([
        {
          input: { create: { width: 200, height: 200, channels: 3, background: '#0000ff' } },
          left: 200,
          top: 0,
        },
      ])
      .png()
      .toBuffer();

  test('keeps only the part chosen', async () => {
    const userId = await newPerson();
    const { outcome } = await testProfiles.setPhoto({
      userId,
      image: await halves(),
      crop: { left: 220, top: 20, width: 150, height: 150 },
    });
    const card = outcome?.$case === 'card' ? outcome.value : undefined;
    const kept = await (await testProfiles.photo(card?.photo ?? '')).arrayBuffer();
    const image = sharp(Buffer.from(kept));
    expect(await image.metadata()).toMatchObject({ width: 150, height: 150 });
    const { dominant } = await image.stats();
    expect(dominant.b).toBeGreaterThan(200);
    expect(dominant.r).toBeLessThan(50);
  });

  test('a part outside the photo is refused', async () => {
    const userId = await newPerson();
    const { outcome } = await testProfiles.setPhoto({
      userId,
      image: await halves(),
      crop: { left: 300, top: 0, width: 200, height: 200 },
    });
    expect(outcome?.$case).toBe('denial');
  });
});
