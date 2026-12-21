import { createHash } from 'node:crypto';

/**
 * Where Eventos keeps, in Redis, the point found for an address, so the same address is never
 * asked of Nominatim twice; the same address however it was spaced or capitalised. Only for
 * servers: the sample people fill it too, so their events never ask Nominatim.
 */
export function placeKey(address: string): string {
  const normalized = address.toLowerCase().replace(/\s+/g, ' ').trim();
  return `events:geo:${createHash('sha256').update(normalized).digest('hex')}`;
}

/** How a point is kept under its key. */
export function keptPoint(latitude: number, longitude: number): string {
  return `${latitude},${longitude}`;
}
