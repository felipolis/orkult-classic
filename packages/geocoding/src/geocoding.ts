import { readFileSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const ANSWER_WITHIN_MS = 5_000;

export type Point = { latitude: number; longitude: number };

/** What the map service said: a point, no such place, or nothing to go by this time. */
export type Lookup =
  | { found: Point }
  | { notFound: true }
  /** Refused, as when the service blocks us: no more asking for a while. */
  | { blocked: true }
  | { failed: true };

const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string };

/**
 * Finding an address on the map, with Nominatim's rules (operations.osmfoundation.org/policies/
 * nominatim): one address once, when it is saved, never as it is typed; our own User-Agent;
 * nothing about the person. "GEOCODING=off" turns it off without a new version.
 */
@Injectable()
export class Geocoding {
  private readonly settings = readSettings({
    GEOCODING: z.enum(['on', 'off']),
    NOMINATIM_URL: z.url({ protocol: /^https?$/ }),
  });

  get on(): boolean {
    return this.settings.GEOCODING === 'on';
  }

  /** How a newly saved address starts: looked up later, or never. */
  firstState(address: string): 'pending' | 'none' {
    return this.on && address !== '' ? 'pending' : 'none';
  }

  /** With a country (ISO code), only places in it. */
  async lookUp(address: string, country?: string): Promise<Lookup> {
    const url = new URL('search', withSlash(this.settings.NOMINATIM_URL));
    url.search = new URLSearchParams({
      q: address,
      format: 'jsonv2',
      limit: '1',
      ...(country ? { countrycodes: country.toLowerCase() } : {}),
    }).toString();
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': `Orkult/${version}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
      });
      if (response.status === 403 || response.status === 429) return { blocked: true };
      if (!response.ok) return { failed: true };
      const places = z
        .array(
          z.object({
            lat: z.coerce.number().min(-90).max(90),
            lon: z.coerce.number().min(-180).max(180),
          }),
        )
        .safeParse(await response.json());
      if (!places.success) return { failed: true };
      const [place] = places.data;
      if (!place) return { notFound: true };
      return { found: { latitude: place.lat, longitude: place.lon } };
    } catch {
      return { failed: true };
    }
  }
}

function withSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}
