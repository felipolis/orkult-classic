import { Audience } from '@orkult/contracts/profiles';
import { inTransaction } from '@orkult/service-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { LeftoversCleaner } from '../src/lifecycle/leftovers.cleaner.js';
import { rememberPlace } from '../src/places/remember-place.js';
import { newPerson } from './support/people.js';
import { type Perfil, startPerfil } from './support/perfil.js';

let perfil: Perfil;

beforeAll(async () => {
  perfil = await startPerfil();
}, 180_000);

afterAll(() => perfil.stop());

/** One city a second is looked up. */
const FOUND_WITHIN_MS = 30_000;

test('friends show where they live, once their city is found, if they let friends see it', async () => {
  const { nominatim } = perfil;
  nominatim.places.set('recife, pe', { lat: -8.05, lon: -34.9 });
  const inRecife = { city: 'Recife', state: 'PE' };
  const [ana, bia, caio, davi, eva, fabio] = await Promise.all([
    newPerson(perfil),
    newPerson(perfil, { ...inRecife, firstName: 'Bia' }),
    newPerson(perfil, { city: ' RECIFE ', state: 'pe', firstName: 'Caio' }),
    newPerson(perfil, { ...inRecife, firstName: 'Davi', placeAudience: Audience.AUDIENCE_ONLY_ME }),
    newPerson(perfil, { firstName: 'Eva' }),
    newPerson(perfil, { city: 'Lugar Nenhum', firstName: 'Fábio' }),
  ]);
  const stranger = await newPerson(perfil, inRecife);
  perfil.friendsAre(ana, [fabio, eva, davi, caio, bia]);

  const point = { latitude: -8.05, longitude: -34.9 };
  await vi.waitFor(async () => {
    const { friends } = await perfil.friendsMap({ viewerId: ana });
    expect(friends.map(({ card, point }) => [card?.firstName, point])).toEqual([
      ['Bia', point],
      ['Caio', point],
      ['Davi', undefined],
      ['Eva', undefined],
      ['Fábio', undefined],
    ]);
  }, FOUND_WITHIN_MS);
  expect((await perfil.friendsMap({ viewerId: stranger })).friends).toEqual([]);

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
  await newPerson(perfil, { city: 'Cidade A', state: 'SP' });
  // Left behind by someone who changed theirs many times in a row, all of them older in the line.
  await perfil.database.query(
    `INSERT INTO places (city, state, country, place_after)
     SELECT 'cidade ' || n, 'sp', 'BR', now() - interval '1 hour' FROM generate_series(1, 200) AS n`,
  );
  await vi.waitFor(
    () => expect(perfil.nominatim.asked.map(({ q }) => q)).toContain('cidade a, sp'),
    FOUND_WITHIN_MS,
  );
  expect(perfil.nominatim.asked.map(({ q }) => q)).not.toContain('cidade 1, sp');

  await perfil.service.get(LeftoversCleaner).clean();
  const { rows } = await perfil.database.query("SELECT city FROM places WHERE city LIKE 'cidade%'");
  expect(rows).toEqual([{ city: 'cidade a' }]);
}, 90_000);

test('a city left behind stays while someone is moving to it', async () => {
  const place = { city: 'Olinda', state: 'PE', country: 'BR' };
  await inTransaction(perfil.database, (transaction) => rememberPlace(transaction, place));
  const left = async () =>
    (await perfil.database.query("SELECT FROM places WHERE city = 'olinda'")).rowCount;
  await inTransaction(perfil.database, async (transaction) => {
    await rememberPlace(transaction, place);
    await perfil.service.get(LeftoversCleaner).clean();
  });
  expect(await left()).toBe(1);
  await perfil.service.get(LeftoversCleaner).clean();
  expect(await left()).toBe(0);
}, 90_000);
