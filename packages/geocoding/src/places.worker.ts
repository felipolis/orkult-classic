import { Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { KEPT_SECONDS, keptPoint, placeKey } from '@orkult/contracts/kept-places';
import { type Redis, type Repetition, repeat } from '@orkult/service-kit';
import type { Geocoding, Lookup, Point } from './geocoding.js';

/** Nominatim takes at most one request a second, from all of Orkult together. */
const TURN_MS = 1_000;
/** Refused, nobody asks again for this long. */
const BLOCKED_FOR_SECONDS = 60 * 60;
/** Shared by every service that asks: the rules are for Orkult, not for each of them. */
const BLOCKED_KEY = 'geocoding:blocked';
const TURN_KEY = 'geocoding:turn';
const NOT_FOUND = 'none';

/** While one worker looks a place up, the others leave it alone this long. */
export const CLAIMED_FOR = '30 seconds';
/** A failed lookup is tried again after this, twice as long after each failure... */
export const FIRST_RETRY = '1 minute';
/** ...and after this many failures (about two hours in all), it has no place on the map. */
export const MOST_TRIES = 8;

/** Something waiting for its place on the map. */
export type Waiting = { address: string; country?: string };
export type Placed = Point | 'not found';

/**
 * Looks up what is waiting in a table of the service, one at a time, the longest waiting first.
 * The service says how its table gives and takes; this keeps the rules of Nominatim.
 */
export abstract class PlacesWorker<Item extends Waiting>
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(PlacesWorker.name);
  private working?: Repetition;

  constructor(
    private readonly redis: Redis,
    private readonly geocoding: Geocoding,
  ) {}

  /** The one waiting longest, taken so no other worker asks about it at the same time. */
  protected abstract claim(): Promise<Item | undefined>;
  /** Not asked this time, through no fault of the address: back in the line. */
  protected abstract release(item: Item): Promise<void>;
  /** Nominatim failed on it: tried again later, until it is given up. */
  protected abstract failed(item: Item): Promise<void>;
  /** Only if it is still what was looked up: a change meanwhile is looked up anew. */
  protected abstract place(item: Item, placed: Placed): Promise<void>;

  onApplicationBootstrap(): void {
    if (this.geocoding.on) this.working = repeat('PlacesWorker', TURN_MS, () => this.placeNext());
  }

  async onApplicationShutdown(): Promise<void> {
    await this.working?.stop();
  }

  async placeNext(): Promise<void> {
    const item = await this.claim();
    if (!item) return;
    const key = placeKey(item.address, item.country);
    const known = readKept(await this.redis.client.get(key).catch(() => null));
    if (known) {
      await this.place(item, known);
      return;
    }
    if (!(await this.mayAsk())) {
      await this.release(item);
      return;
    }
    const lookup: Lookup = await this.geocoding.lookUp(item.address, item.country);
    if ('blocked' in lookup) {
      this.logger.warn(`Nominatim refused us: no asking for ${BLOCKED_FOR_SECONDS} s`);
      await this.redis.client.set(BLOCKED_KEY, '1', { EX: BLOCKED_FOR_SECONDS }).catch(() => {});
      await this.release(item);
      return;
    }
    if ('failed' in lookup) {
      await this.failed(item);
      return;
    }
    const placed = 'found' in lookup ? lookup.found : 'not found';
    const kept = placed === 'not found' ? NOT_FOUND : keptPoint(placed.latitude, placed.longitude);
    await this.redis.client.set(key, kept, { EX: KEPT_SECONDS }).catch(() => {});
    await this.place(item, placed);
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
}

/** What the cache says, if anything readable. */
function readKept(kept: string | null): Placed | undefined {
  if (kept === null) return undefined;
  if (kept === NOT_FOUND) return 'not found';
  const [latitude, longitude] = kept.split(',').map(Number);
  if (latitude === undefined || longitude === undefined) return undefined;
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) return undefined;
  return { latitude, longitude };
}
