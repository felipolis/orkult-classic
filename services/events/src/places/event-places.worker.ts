import { Injectable } from '@nestjs/common';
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

type Pending = { id: string; address: string };

/**
 * The addresses of new and moved events. The event is saved before, and its page shows the
 * address as text until the point is there.
 */
@Injectable()
export class EventPlacesWorker extends PlacesWorker<Pending> {
  constructor(
    private readonly pool: Pool,
    redis: Redis,
    geocoding: Geocoding,
  ) {
    super(redis, geocoding);
  }

  protected async claim(): Promise<Pending | undefined> {
    const { rows } = await this.pool.query<Pending>(
      `UPDATE events e SET place_after = now() + $1::interval
       FROM (SELECT id FROM events WHERE geo = 'pending' AND place_after <= now()
             ORDER BY place_after LIMIT 1 FOR UPDATE SKIP LOCKED) next
       WHERE e.id = next.id
       RETURNING e.id, e.address`,
      [CLAIMED_FOR],
    );
    return rows[0];
  }

  protected async release(event: Pending): Promise<void> {
    await this.pool.query(
      `UPDATE events SET place_after = now()
       WHERE id = $1 AND address = $2 AND geo = 'pending'`,
      [event.id, event.address],
    );
  }

  protected async failed(event: Pending): Promise<void> {
    await this.pool.query(
      `UPDATE events SET place_tries = place_tries + 1,
         place_after = now() + $3::interval * power(2, place_tries),
         geo = CASE WHEN place_tries + 1 >= $4 THEN 'not_found' ELSE geo END
       WHERE id = $1 AND address = $2 AND geo = 'pending'`,
      [event.id, event.address, FIRST_RETRY, MOST_TRIES],
    );
  }

  protected async place(event: Pending, placed: Placed): Promise<void> {
    const point = placed === 'not found' ? undefined : placed;
    await this.pool.query(
      `UPDATE events SET geo = $3, latitude = $4, longitude = $5
       WHERE id = $1 AND address = $2 AND geo = 'pending'`,
      [
        event.id,
        event.address,
        point ? 'found' : 'not_found',
        point?.latitude ?? null,
        point?.longitude ?? null,
      ],
    );
  }
}
