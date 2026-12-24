import { Audience } from '@orkult/contracts/profiles';
import { inTransaction } from '@orkult/service-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { LeftoversCleaner } from '../src/lifecycle/leftovers.cleaner.js';
import { rememberPlace } from '../src/places/remember-place.js';
import { newPerson } from './support/people.js';
import { startProfiles, type TestProfiles } from './support/profiles.js';

let testProfiles: TestProfiles;

beforeAll(async () => {
  testProfiles = await startProfiles();
}, 180_000);

afterAll(() => testProfiles.stop());

/** One city a second is looked up. */
const FOUND_WITHIN_MS = 30_000;

test('friends show where they live, once their city is found, if they let friends see it', async () => {
  const { nominatim } = testProfiles;
  nominatim.places.set('recife, pe', { lat: -8.05, lon: -34.9 });
  const inRecife = { city: 'Recife', state: 'PE' };
  const [ana, bia, caio, davi, eva, fabio] = await Promise.all([
    newPerson(testProfiles),
    newPerson(testProfiles, { ...inRecife, firstName: 'Bia' }),
    newPerson(testProfiles, { city: ' RECIFE ', state: 'pe', firstName: 'Caio' }),
    newPerson(testProfiles, {
      ...inRecife,
      firstName: 'Davi',
      placeAudience: Audience.AUDIENCE_ONLY_ME,
    }),
    newPerson(testProfiles, { firstName: 'Eva' }),
    newPerson(testProfiles, { city: 'Lugar Nenhum', firstName: 'Fábio' }),
  ]);
  const stranger = await newPerson(testProfiles, inRecife);
  testProfiles.friendsAre(ana, [fabio, eva, davi, caio, bia]);

  const point = { latitude: -8.05, longitude: -34.9 };
  await vi.waitFor(async () => {
    const { friends } = await testProfiles.friendsMap({ viewerId: ana });
    expect(friends.map(({ card, point }) => [card?.firstName, point])).toEqual([
      ['Bia', point],
      ['Caio', point],
      ['Davi', undefined],
      ['Eva', undefined],
      ['Fábio', undefined],
    ]);
  }, FOUND_WITHIN_MS);
  expect((await testProfiles.friendsMap({ viewerId: stranger })).friends).toEqual([]);

  // The city is asked once, within its country, and nothing says who lives there.
  await vi.waitFor(
    () => expect(nominatim.asked.map(({ q }) => q)).toContain('lugar nenhum'),
    FOUND_WITHIN_MS,
  );
  expect(nominatim.asked.filter(({ q }) => q.includes('recife'))).toEqual([
    { q: 'recife, pe', country: 'br', userAgent: expect.stringMatching(/^Orkult\//) },
  ]);
}, 90_000);

test('a city nobody lives in any more is never asked about, and is forgotten', async () => {
  await newPerson(testProfiles, { city: 'Cidade A', state: 'SP' });
  // Left behind by someone who changed theirs many times in a row, all of them older in the line.
  await testProfiles.database.query(
    `INSERT INTO places (city, state, country, place_after)
     SELECT 'cidade ' || n, 'sp', 'BR', now() - interval '1 hour' FROM generate_series(1, 200) AS n`,
  );
  await vi.waitFor(
    () => expect(testProfiles.nominatim.asked.map(({ q }) => q)).toContain('cidade a, sp'),
    FOUND_WITHIN_MS,
  );
  expect(testProfiles.nominatim.asked.map(({ q }) => q)).not.toContain('cidade 1, sp');

  await testProfiles.service.get(LeftoversCleaner).clean();
  const { rows } = await testProfiles.database.query(
    "SELECT city FROM places WHERE city LIKE 'cidade%'",
  );
  expect(rows).toEqual([{ city: 'cidade a' }]);
}, 90_000);

test('a city left behind stays while someone is moving to it', async () => {
  const place = { city: 'Olinda', state: 'PE', country: 'BR' };
  await inTransaction(testProfiles.database, (transaction) => rememberPlace(transaction, place));
  const left = async () =>
    (await testProfiles.database.query("SELECT FROM places WHERE city = 'olinda'")).rowCount;
  await inTransaction(testProfiles.database, async (transaction) => {
    await rememberPlace(transaction, place);
    await testProfiles.service.get(LeftoversCleaner).clean();
  });
  expect(await left()).toBe(1);
  await testProfiles.service.get(LeftoversCleaner).clean();
  expect(await left()).toBe(0);
}, 90_000);
