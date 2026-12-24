import { cityAddress, KEPT_SECONDS, keptPoint, placeKey } from '@orkult/contracts/kept-places';
import { readIdentity } from '@orkult/identity';
import { createClient } from 'redis';

export type SamplePlace = {
  address: string;
  country?: string;
  latitude: number;
  longitude: number;
};

/** Where the sample people live, for "mapa dos amigos". */
export const cities: SamplePlace[] = [
  city('São Paulo', 'SP', 'BR', -23.5507, -46.6334),
  city('Rio de Janeiro', 'RJ', 'BR', -22.9068, -43.1729),
  city('Belo Horizonte', 'MG', 'BR', -19.9191, -43.9387),
  city('Porto Alegre', 'RS', 'BR', -30.0318, -51.2065),
  city('Salvador', 'BA', 'BR', -12.9714, -38.5014),
  city('Curitiba', 'PR', 'BR', -25.4284, -49.2733),
  city('Recife', 'PE', 'BR', -8.0543, -34.8813),
  city('Florianópolis', 'SC', 'BR', -27.5954, -48.548),
  city('Manaus', 'AM', 'BR', -3.119, -60.0217),
  city('London', '', 'GB', 51.5074, -0.1278),
  city('Lisbon', '', 'PT', 38.7223, -9.1393),
  city('Boston', 'MA', 'US', 42.3601, -71.0589),
  city('Toronto', 'ON', 'CA', 43.6532, -79.3832),
  city('Mumbai', '', 'IN', 19.076, 72.8777),
];

/** Puts each point in Redis, where the services look before asking Nominatim. */
export async function keepPoints(places: SamplePlace[]): Promise<void> {
  const redis = createClient({
    url: process.env.REDIS_URL,
    socket: { tls: true, ...readIdentity() },
  });
  await redis.connect();
  try {
    for (const { address, country, latitude, longitude } of places) {
      await redis.set(placeKey(address, country), keptPoint(latitude, longitude), {
        EX: KEPT_SECONDS,
      });
    }
  } finally {
    redis.destroy();
  }
}

function city(
  name: string,
  state: string,
  country: string,
  latitude: number,
  longitude: number,
): SamplePlace {
  return { address: cityAddress(name, state), country, latitude, longitude };
}
