import { status } from '@grpc/grpc-js';
import { Relation } from '@orkult/contracts/friends';
import { keysOf, MAX_FIELD_LENGTH, type Tab } from '@orkult/contracts/profile-fields';
import { Audience, type Field, UpdateGeneralDenial } from '@orkult/contracts/profiles';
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

/** Every key of the tab at friends, unless said otherwise. */
function keys(tab: Tab, given: Record<string, Audience> = {}) {
  return keysOf(tab).map((key) => ({ key, audience: given[key] ?? Audience.AUDIENCE_FRIENDS }));
}

async function save(userId: string, tab: Tab, fields: Field[], given?: Record<string, Audience>) {
  return testProfiles.updateFields({ userId, tab, fields, keys: keys(tab, given) });
}

async function seenBy(ownerId: string, relation: Relation) {
  testProfiles.relationIs(relation);
  const { profile } = await testProfiles.getProfile({ ownerId, viewerId: '1' });
  return profile?.fields ?? [];
}

describe('saving a tab', () => {
  test('keeps what is filled in, in the order of 2008, and drops the empty and "não há resposta"', async () => {
    const userId = await newPerson();
    const result = await save(userId, 'social', [
      { name: 'movies', values: ['  Cidade de Deus\r\nTropa de Elite  '] },
      { name: 'humor', values: ['friendly', 'clever'] },
      { name: 'children', values: ['no'] },
      { name: 'religion', values: ['no-answer'] },
      { name: 'books', values: ['   '] },
    ]);
    expect(result.outcome?.$case).toBe('updated');

    const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: userId });
    expect(profile?.fields).toEqual([
      { name: 'children', values: ['no'] },
      // In the order of the list, as the form shows them.
      { name: 'humor', values: ['clever', 'friendly'] },
      { name: 'movies', values: ['Cidade de Deus\nTropa de Elite'] },
    ]);
  });

  test('a tab saved again replaces only its own fields', async () => {
    const userId = await newPerson();
    await save(userId, 'social', [{ name: 'music', values: ['samba'] }]);
    await save(userId, 'personal', [{ name: 'height', values: ['173'] }]);
    await save(userId, 'social', [{ name: 'sports', values: ['futebol'] }]);

    const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: userId });
    expect(profile?.fields.map(({ name }) => name)).toEqual(['sports', 'height']);
  });

  test('whom one dates is kept only with "namoro"', async () => {
    const userId = await newPerson();
    await save(userId, 'general', [
      { name: 'hereFor', values: ['friends'] },
      { name: 'datingWith', values: ['women'] },
    ]);
    const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: userId });
    expect(profile?.fields).toEqual([{ name: 'hereFor', values: ['friends'] }]);
  });

  test('anything the form could not send is refused, and nothing changes', async () => {
    const userId = await newPerson();
    await save(userId, 'social', [{ name: 'music', values: ['samba'] }]);
    const refused = [
      save(userId, 'social', [{ name: 'height', values: ['173'] }]),
      save(userId, 'social', [{ name: 'religion', values: ['jedi'] }]),
      save(userId, 'social', [{ name: 'music', values: ['a'.repeat(MAX_FIELD_LENGTH + 1)] }]),
      save(userId, 'social', [{ name: 'humor', values: ['friendly', 'friendly'] }]),
      save(userId, 'personal', [{ name: 'height', values: ['3 metros'] }]),
      save(userId, 'nope' as Tab, []),
      testProfiles.updateFields({ userId, tab: 'contact', fields: [], keys: [] }),
    ];
    for (const call of refused) {
      await expect(call).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
    }
    const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: userId });
    expect(profile?.fields).toEqual([{ name: 'music', values: ['samba'] }]);
  });

  test('without a profile, nothing is saved', async () => {
    const result = await save('99999', 'social', [{ name: 'music', values: ['samba'] }]);
    expect(result.outcome).toEqual({
      $case: 'denial',
      value: UpdateGeneralDenial.UPDATE_GENERAL_DENIAL_NO_PROFILE,
    });
  });

  test('saves of the same tab at once leave one of them whole, never a mix', async () => {
    const userId = await newPerson();
    const versions = Array.from({ length: 8 }, (_, index) => [
      { name: 'music', values: [`music ${index}`] },
      { name: 'movies', values: [`movies ${index}`] },
    ]);
    await Promise.all(versions.map((fields) => save(userId, 'social', fields)));

    const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: userId });
    const [music, movies] = profile?.fields ?? [];
    expect(movies?.values[0]?.replace('movies ', '')).toBe(music?.values[0]?.replace('music ', ''));
  });
});

test('who likes a subject is found by its words, and only among the people asked', async () => {
  const [reader, singer, other] = [await newPerson(), await newPerson(), await newPerson()];
  await save(reader, 'social', [{ name: 'books', values: ['Clássicos, ficção e Culinária'] }]);
  await save(singer, 'social', [{ name: 'music', values: ['violões e samba'] }]);
  // Where someone works is not what they like.
  await save(other, 'professional', [{ name: 'jobTitle', values: ['ficcao'] }]);
  const among = async (words: string[], userIds = [reader, singer, other]) =>
    (await testProfiles.interestedIn({ userIds, words })).userIds.toSorted();
  expect(await among(['ficcao'])).toEqual([reader]);
  expect(await among(['violo', 'classico'])).toEqual([reader, singer].toSorted());
  expect(await among(['ficcao'], [singer])).toEqual([]);
  expect(await among([])).toEqual([]);
  await expect(among(["a' | b"])).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
});

describe('keys', () => {
  test('each key opens its fields to whom it says; fields without a key go with the profile', async () => {
    const userId = await newPerson();
    await save(
      userId,
      'contact',
      [
        { name: 'homePhone', values: ['(11) 5555-0100'] },
        { name: 'address1', values: ['Rua Augusta, 100'] },
        { name: 'addressCity', values: ['São Paulo'] },
      ],
      { homePhone: Audience.AUDIENCE_ONLY_ME, address: Audience.AUDIENCE_FRIENDS_OF_FRIENDS },
    );
    await save(userId, 'personal', [{ name: 'headline', values: ['Sempre sorrindo'] }]);

    const names = async (relation: Relation) =>
      (await seenBy(userId, relation)).map(({ name }) => name);
    expect(await names(Relation.RELATION_NONE)).toEqual(['headline']);
    expect(await names(Relation.RELATION_FRIEND_OF_FRIEND)).toEqual([
      'address1',
      'addressCity',
      'headline',
    ]);
    expect(await names(Relation.RELATION_FRIEND)).toEqual(['address1', 'addressCity', 'headline']);

    const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: userId });
    expect(profile?.fields.map(({ name }) => name)).toContain('homePhone');
    expect(profile?.ownKeys).toContainEqual({
      key: 'homePhone',
      audience: Audience.AUDIENCE_ONLY_ME,
    });
    expect(profile?.ownKeys).toContainEqual({
      key: 'college',
      audience: Audience.AUDIENCE_FRIENDS,
    });
  });

  test('the wishlist is for friends, until its key says otherwise', async () => {
    const userId = await newPerson();
    const wish = { name: 'wishlist', values: ['Um violão'] };
    await save(userId, 'general', [wish]);
    expect(await seenBy(userId, Relation.RELATION_NONE)).toEqual([]);
    expect(await seenBy(userId, Relation.RELATION_FRIEND)).toEqual([wish]);
    await save(userId, 'general', [wish], { wishlist: Audience.AUDIENCE_EVERYONE });
    expect(await seenBy(userId, Relation.RELATION_NONE)).toEqual([wish]);
  });

  test('the owner looks through the eyes of a stranger', async () => {
    const userId = await newPerson();
    await save(userId, 'social', [{ name: 'sexualOrientation', values: ['straight'] }]);
    const { profile } = await testProfiles.getProfile({
      ownerId: userId,
      viewerId: userId,
      seenAs: Audience.AUDIENCE_EVERYONE,
    });
    expect(profile?.fields).toEqual([]);
    expect(profile?.ownKeys).toEqual([]);
  });

  test('what only the owner sees never reaches the topic', async () => {
    const userId = await newPerson();
    await testProfiles.announced();
    await save(
      userId,
      'contact',
      [
        { name: 'mobilePhone', values: ['(11) 9999-0000'] },
        { name: 'otherEmails', values: ['ben@example.org'] },
      ],
      { mobilePhone: Audience.AUDIENCE_ONLY_ME, otherEmails: Audience.AUDIENCE_EVERYONE },
    );
    await untilRead(async () =>
      expect(await testProfiles.announced()).toEqual([
        {
          $case: 'fieldsUpdated',
          value: {
            userId,
            tab: 'contact',
            fields: [
              {
                name: 'otherEmails',
                values: ['ben@example.org'],
                audience: Audience.AUDIENCE_EVERYONE,
              },
            ],
            changed: ['otherEmails'],
          },
        },
      ]),
    );
  });

  test('the topic says which fields a save filled or changed: the news for friends', async () => {
    const userId = await newPerson();
    await testProfiles.announced();
    const keys = { mobilePhone: Audience.AUDIENCE_FRIENDS, otherEmails: Audience.AUDIENCE_FRIENDS };
    await save(userId, 'contact', [{ name: 'otherEmails', values: ['a@example.org'] }], keys);
    await untilRead(async () =>
      expect((await testProfiles.announced()).map((event) => event?.$case)).toEqual([
        'fieldsUpdated',
      ]),
    );

    await save(
      userId,
      'contact',
      [
        { name: 'otherEmails', values: ['a@example.org'] },
        { name: 'mobilePhone', values: ['(11) 9999-0000'] },
      ],
      keys,
    );
    await save(
      userId,
      'contact',
      [
        { name: 'otherEmails', values: ['a@example.org'] },
        { name: 'mobilePhone', values: ['(11) 9999-0000'] },
      ],
      keys,
    );
    await untilRead(async () =>
      expect(
        (await testProfiles.announced()).map((event) =>
          event?.$case === 'fieldsUpdated' ? event.value.changed : undefined,
        ),
      ).toEqual([['mobilePhone'], []]),
    );
  });

  test('options picked in another order are the same answer, kept in the order of the list', async () => {
    const userId = await newPerson();
    await testProfiles.announced();
    const keys = { humor: Audience.AUDIENCE_FRIENDS, style: Audience.AUDIENCE_FRIENDS };
    await save(userId, 'social', [{ name: 'humor', values: ['friendly', 'clever'] }], keys);
    const { profile } = await testProfiles.getProfile({ ownerId: userId, viewerId: userId });
    expect(profile?.fields.find(({ name }) => name === 'humor')?.values).toEqual([
      'clever',
      'friendly',
    ]);
    await untilRead(async () => expect(await testProfiles.announced()).toHaveLength(1));

    await save(userId, 'social', [{ name: 'humor', values: ['clever', 'friendly'] }], keys);
    await untilRead(async () =>
      expect(
        (await testProfiles.announced()).map((event) =>
          event?.$case === 'fieldsUpdated' ? event.value.changed : undefined,
        ),
      ).toEqual([[]]),
    );
  });
});

test('leaving Orkult takes every field and key', async () => {
  const userId = await newPerson();
  await save(userId, 'social', [{ name: 'music', values: ['samba'] }], {
    sexualOrientation: Audience.AUDIENCE_ONLY_ME,
  });
  await testProfiles.deleteAccount(userId);
  await untilRead(async () => {
    const { rows } = await testProfiles.database.query(
      'SELECT FROM fields WHERE user_id = $1 UNION ALL SELECT FROM field_keys WHERE user_id = $1',
      [userId],
    );
    expect(rows).toEqual([]);
  });
});
