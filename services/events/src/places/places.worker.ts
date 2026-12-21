import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { keptPoint, placeKey } from '@orkult/contracts/event-places';
import { Redis, type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';
import { Geocoding, type Lookup } from './geocoding.js';

/** Nominatim takes at most one request a second, from all of Orkult together. */
const TURN_MS = 1_000;
/** Refused, nobody asks again for this long. */
const BLOCKED_FOR_SECONDS = 60 * 60;
/** What was found is kept, so the same address is never asked twice in this long. */
const KEEP_SECONDS = 30 * 24 * 60 * 60;
/** While one worker looks an event up, the others leave it alone this long. */
const CLAIMED_FOR = '30 seconds';
/** A failed lookup is tried again after this, twice as long after each failure... */
const FIRST_RETRY = '1 minute';
/** ...and after this many failures (about four hours in all), the address shows as text for good. */
const MOST_TRIES = 8;
const BLOCKED_KEY = 'events:geocoding-blocked';
const TURN_KEY = 'events:geocoding-turn';
const NOT_FOUND = 'none';

/**
 * Looks up the addresses of new and moved events, one at a time, the longest waiting first. The
 * event is saved before, and its page shows the address as text until the point is there.
 */
@Injectable()
export class PlacesWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PlacesWorker.name);
  private working?: Repetition;

  constructor(
    private readonly pool: Pool,
    private readonly redis: Redis,
    private readonly geocoding: Geocoding,
  ) {}

  onApplicationBootstrap(): void {
    if (this.geocoding.on) this.working = repeat('PlacesWorker', TURN_MS, () => this.placeNext());
  }

  async onApplicationShutdown(): Promise<void> {
    await this.working?.stop();
  }

  async placeNext(): Promise<void> {
    const event = await this.claim();
    if (!event) return;
    const key = placeKey(event.address);
    const known = readKept(await this.redis.client.get(key).catch(() => null));
    if (known) {
      await this.place(event, known);
      return;
    }
    if (!(await this.mayAsk())) {
      await this.release(event);
      return;
    }
    const lookup = await this.geocoding.lookUp(event.address);
    if ('blocked' in lookup) {
      this.logger.warn(`Nominatim refused us: no asking for ${BLOCKED_FOR_SECONDS} s`);
      await this.redis.client.set(BLOCKED_KEY, '1', { EX: BLOCKED_FOR_SECONDS }).catch(() => {});
      await this.release(event);
      return;
    }
    if ('failed' in lookup) {
      await this.failed(event);
      return;
    }
    const kept =
      'found' in lookup ? keptPoint(lookup.found.latitude, lookup.found.longitude) : NOT_FOUND;
    await this.redis.client.set(key, kept, { EX: KEEP_SECONDS }).catch(() => {});
    await this.place(event, lookup);
  }

  /** The event waiting longest, taken so no other worker asks about it at the same time. */
  private async claim(): Promise<Pending | undefined> {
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

  /** Not asked this time, through no fault of the address: back in the line. */
  private async release(event: Pending): Promise<void> {
    await this.pool.query(
      `UPDATE events SET place_after = now()
       WHERE id = $1 AND address = $2 AND geo = 'pending'`,
      [event.id, event.address],
    );
  }

  /** Nominatim failed on it: tried again later, until it is given up. */
  private async failed(event: Pending): Promise<void> {
    await this.pool.query(
      `UPDATE events SET place_tries = place_tries + 1,
         place_after = now() + $3::interval * power(2, place_tries),
         geo = CASE WHEN place_tries + 1 >= $4 THEN 'not_found' ELSE geo END
       WHERE id = $1 AND address = $2 AND geo = 'pending'`,
      [event.id, event.address, FIRST_RETRY, MOST_TRIES],
    );
  }

  /**
   * Only one request a second leaves Orkult, however many workers there are; and none while
   * blocked. Without Redis nobody can tell, so nobody asks.
   */
  private async mayAsk(): Promise<boolean> {
    try {
      if (await this.redis.client.exists(BLOCKED_KEY)) return false;
      return (await this.redis.client.set(TURN_KEY, '1', { NX: true, PX: TURN_MS })) === 'OK';
    } catch {
      return false;
    }
  }

  /** Only if the address is still the one looked up: an edit meanwhile is looked up anew. */
  private async place(event: Pending, lookup: Lookup) {
    const point = 'found' in lookup ? lookup.found : undefined;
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

type Pending = { id: string; address: string };

/** What the cache says, if anything readable. */
function readKept(kept: string | null): Lookup | undefined {
  if (kept === null) return undefined;
  if (kept === NOT_FOUND) return { notFound: true };
  const [latitude, longitude] = kept.split(',').map(Number);
  if (latitude === undefined || longitude === undefined) return undefined;
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) return undefined;
  return { found: { latitude, longitude } };
}
