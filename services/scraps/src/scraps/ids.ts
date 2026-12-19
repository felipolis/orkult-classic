import { randomUUIDv7 } from 'node:crypto';
import { types } from 'cassandra-driver';

/** A version 7 uuid starts with the moment it was made, so newer scraps sort after older ones. */
export function newScrapId(): string {
  return randomUUIDv7();
}

/** The moment, in milliseconds, written in the first 48 bits of the id. */
export function sentAt(scrapId: string): number {
  return Number.parseInt(scrapId.replaceAll('-', '').slice(0, 12), 16);
}

export const person = (id: string): types.Long => types.Long.fromString(id);
export const scrap = (id: string): types.Uuid => types.Uuid.fromString(id);
