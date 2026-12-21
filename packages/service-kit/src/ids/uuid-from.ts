import { createHash } from 'node:crypto';

/**
 * A uuid made from the text, so the same text always gives the same id: a version 8 uuid, the
 * kind RFC 9562 keeps for ids made this way, which every uuid check accepts.
 */
export function uuidFrom(text: string): string {
  const hex = createHash('sha256').update(text).digest('hex');
  const variant = ((Number.parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
