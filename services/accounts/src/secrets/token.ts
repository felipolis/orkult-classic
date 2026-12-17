import { createHash, randomBytes } from 'node:crypto';

/**
 * A secret that opens something: a session or a link in an e-mail. Whoever it is for gets
 * the token; the database keeps only the hash, so reading the database opens nothing.
 */
export function createToken(): { token: string; hash: Buffer } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashOf(token) };
}

export function hashOf(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}
