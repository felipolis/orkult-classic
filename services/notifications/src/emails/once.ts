import { createHash } from 'node:crypto';

/**
 * The id of an e-mail that goes once for good: the same parts always give the same uuid, so a
 * second event about the same thing finds the e-mail already there.
 */
export function onceFor(...parts: string[]): string {
  const bytes = createHash('sha256').update(parts.join(':')).digest().subarray(0, 16);
  // A uuid of version 8 (RFC 9562): made by us, from the hash.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x80;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
