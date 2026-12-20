import { types } from 'cassandra-driver';

/** Lines numbered in one partition of a conversation. */
export const BLOCK_SIZE = 10_000;

/** The same for both of the two, whoever writes first. */
export function conversationOf(a: string, b: string): string {
  return BigInt(a) < BigInt(b) ? `${a}:${b}` : `${b}:${a}`;
}

export function blockOf(number: bigint): number {
  return Number(number / BigInt(BLOCK_SIZE));
}

export const person = (id: string): types.Long => types.Long.fromString(id);
export const long = (number: bigint): types.Long => types.Long.fromString(String(number));
export const uuid = (id: string): types.Uuid => types.Uuid.fromString(id);

export function bigintOf(value: types.Long | null | undefined): bigint {
  return value ? BigInt(value.toString()) : 0n;
}
