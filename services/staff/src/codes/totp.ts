import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { toBase32 } from './base32.js';

// What every app of codes understands (RFC 6238): SHA-1, 6 digits, a new code each 30 seconds.
const STEP_MS = 30_000;
const DIGITS = 6;
/** The length RFC 4226 recommends, and that of SHA-1. */
const KEY_BYTES = 20;

export function newCodeKey(): Buffer {
  return randomBytes(KEY_BYTES);
}

/** The place in time of the code shown at this moment. */
export function stepAt(moment: number): number {
  return Math.floor(moment / STEP_MS);
}

/** The code of a moment, by its place in time (RFC 4226, 5.3). */
export function codeOf(key: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac('sha1', key).update(counter).digest();
  const offset = (hash.at(-1) ?? 0) & 0x0f;
  const number = hash.readUInt32BE(offset) & 0x7fffffff;
  return String(number % 10 ** DIGITS).padStart(DIGITS, '0');
}

/**
 * The place in time of this code, if it is right and newer than the last one used. The code
 * before also counts, for whoever types slowly: no more than that, so there is less to guess.
 */
export function acceptedStep(
  key: Buffer,
  code: string,
  lastStep: number,
  now = Date.now(),
): number | undefined {
  const current = stepAt(now);
  return [current, current - 1].find(
    (step) => step > lastStep && timingSafeEqual(Buffer.from(codeOf(key, step)), bytesOf(code)),
  );
}

/** What the QR code says to the app of codes: the key, and the name it goes under. */
export function codeAddress(key: Buffer, email: string): string {
  const issuer = encodeURIComponent('Orkult equipe');
  return `otpauth://totp/${issuer}:${encodeURIComponent(email)}?secret=${toBase32(key)}&issuer=${issuer}`;
}

/** As many bytes as a code, whatever was typed: the comparison needs both the same length. */
function bytesOf(code: string): Buffer {
  return /^\d{6}$/.test(code) ? Buffer.from(code) : Buffer.alloc(DIGITS);
}
