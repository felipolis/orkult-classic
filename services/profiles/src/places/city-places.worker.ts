import { Injectable } from '@nestjs/common';
import { cityAddress } from '@orkult/contracts/kept-places';
import {
  CLAIMED_FOR,
  FIRST_RETRY,
  Geocoding,
  MOST_TRIES,
  type Placed,
  PlacesWorker,
} from '@orkult/geocoding';
import { Redis } from '@orkult/service-kit';
import { Pool } from 'pg';

type City = { city: string; state: string; country: string; address: string };

/**
 * The cities people live in, while somebody still lives there: someone changing theirs again and
 * again keeps one place in the line, never more. Nominatim hears the city, never who lives in it.
 */
@Injectable()
export class CityPlacesWorker extends PlacesWorker<City> {
  constructor(
    private readonly pool: Pool,
    redis: Redis,
    geocoding: Geocoding,
  ) {
    super(redis, geocoding);
  }

  protected async claim(): Promise<City | undefined> {
    const { rows } = await this.pool.query<Omit<City, 'address'>>(
      `UPDATE places SET place_after = now() + $1::interval
       FROM (SELECT city, state, country FROM places
             WHERE geo = 'pending' AND place_after <= now() AND ${LIVED_IN}
             ORDER BY place_after LIMIT 1 FOR UPDATE SKIP LOCKED) next
       WHERE places.city = next.city AND places.state = next.state
         AND places.country = next.country
       RETURNING places.city, places.state, places.country`,
      [CLAIMED_FOR],
    );
    const [next] = rows;
    return next && { ...next, address: cityAddress(next.city, next.state) };
  }

  protected async release({ city, state, country }: City): Promise<void> {
    await this.pool.query(
      `UPDATE places SET place_after = now()
       WHERE city = $1 AND state = $2 AND country = $3 AND geo = 'pending'`,
      [city, state, country],
    );
  }

  protected async failed({ city, state, country }: City): Promise<void> {
    await this.pool.query(
      `UPDATE places SET place_tries = place_tries + 1,
         place_after = now() + $4::interval * power(2, place_tries),
         geo = CASE WHEN place_tries + 1 >= $5 THEN 'not_found' ELSE geo END
       WHERE city = $1 AND state = $2 AND country = $3 AND geo = 'pending'`,
      [city, state, country, FIRST_RETRY, MOST_TRIES],
    );
  }

  protected async place({ city, state, country }: City, placed: Placed): Promise<void> {
    const point = placed === 'not found' ? undefined : placed;
    await this.pool.query(
      `UPDATE places SET geo = $4, latitude = $5, longitude = $6
       WHERE city = $1 AND state = $2 AND country = $3 AND geo = 'pending'`,
      [
        city,
        state,
        country,
        point ? 'found' : 'not_found',
        point?.latitude ?? null,
        point?.longitude ?? null,
      ],
    );
  }
}

/** Of a row of `places`: somebody still lives there. */
export const LIVED_IN = `EXISTS (
  SELECT FROM general
  WHERE lower(general.city) = places.city AND lower(general.state) = places.state
    AND general.country = places.country
)`;
