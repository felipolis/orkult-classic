import { createHash } from 'node:crypto';

/**
 * Where the point found for an address is kept, in Redis, so the same address is never asked of
 * Nominatim twice, however it was spaced or capitalised. Only for servers: the sample people fill
 * it too, so what is theirs never asks Nominatim.
 */
export function placeKey(address: string, country = ''): string {
  const normalized = address.toLowerCase().replace(/\s+/g, ' ').trim();
  const where = country ? `${normalized}|${country}` : normalized;
  return `geocoding:place:${createHash('sha256').update(where).digest('hex')}`;
}

/** What was found is kept this long. */
export const KEPT_SECONDS = 30 * 24 * 60 * 60;

/** How a point is kept under its key. */
export function keptPoint(latitude: number, longitude: number): string {
  return `${latitude},${longitude}`;
}

/** What is looked up for someone's city: the state, when they gave one, tells namesakes apart. */
export function cityAddress(city: string, state: string): string {
  return state ? `${city}, ${state}` : city;
}
