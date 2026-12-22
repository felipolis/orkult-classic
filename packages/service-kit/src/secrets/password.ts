import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const argon2Async = promisify(argon2);

// OWASP's minimum for Argon2id: 19 MiB, 2 passes, 1 lane.
const COST = { memory: 19_456, passes: 2, parallelism: 1 };
const SALT_BYTES = 16;
const HASH_BYTES = 32;

/** The hash in the usual text format, which carries its own salt and cost. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt, COST, HASH_BYTES);
  const { memory, passes, parallelism } = COST;
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${base64(salt)}$${base64(hash)}`;
}

/** Without a hash to compare with, it takes as long and answers no. */
export async function isPasswordRight(
  password: string,
  passwordHash: string | undefined,
): Promise<boolean> {
  const { salt, hash, cost } = parse(passwordHash ?? NOBODYS_HASH);
  const right = timingSafeEqual(await derive(password, salt, cost, hash.length), hash);
  return right && passwordHash !== undefined;
}

const NOBODYS_HASH = await hashPassword(randomBytes(32).toString('base64'));

function derive(password: string, nonce: Buffer, cost: typeof COST, tagLength: number) {
  // The same letters may be typed as different characters: "é" is one or two, by keyboard.
  const message = password.normalize('NFKC');
  return argon2Async('argon2id', { message, nonce, tagLength, ...cost });
}

function parse(text: string): { salt: Buffer; hash: Buffer; cost: typeof COST } {
  const parts = text.match(/^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/);
  if (!parts) throw new Error('A stored password hash is not in the expected format');
  const [, memory, passes, parallelism, salt = '', hash = ''] = parts;
  return {
    salt: Buffer.from(salt, 'base64'),
    hash: Buffer.from(hash, 'base64'),
    cost: { memory: Number(memory), passes: Number(passes), parallelism: Number(parallelism) },
  };
}

function base64(bytes: Buffer): string {
  return bytes.toString('base64').replace(/=+$/, '');
}
