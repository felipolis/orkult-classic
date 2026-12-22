import { describe, expect, test } from 'vitest';
import { fromBase32, toBase32 } from '../src/codes/base32.js';
import { Sealed } from '../src/codes/sealed.js';
import { acceptedStep, codeAddress, codeOf, stepAt } from '../src/codes/totp.js';
import { isEasyPassword } from '../src/passwords/easy-password.js';

/** The key of the examples in RFC 4226 and RFC 6238. */
const KEY = Buffer.from('12345678901234567890');

describe('the codes of the phone', () => {
  test.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('at %i seconds is what RFC 6238 says', (seconds, code) => {
    expect(codeOf(KEY, stepAt(seconds * 1000))).toBe(code);
  });

  test('the current one and the one before count, each once', () => {
    const now = 1_800_000_000_000;
    const step = stepAt(now);

    expect(acceptedStep(KEY, codeOf(KEY, step), 0, now)).toBe(step);
    expect(acceptedStep(KEY, codeOf(KEY, step - 1), 0, now)).toBe(step - 1);
    expect(acceptedStep(KEY, codeOf(KEY, step - 2), 0, now)).toBeUndefined();
    expect(acceptedStep(KEY, codeOf(KEY, step + 1), 0, now)).toBeUndefined();
    expect(acceptedStep(KEY, codeOf(KEY, step), step, now)).toBeUndefined();
    expect(acceptedStep(KEY, codeOf(KEY, step - 1), step, now)).toBeUndefined();
  });

  test.each(['', '12345', '1234567', '12345a', '１２３４５６'])('"%s" is no code', (typed) => {
    expect(acceptedStep(KEY, typed, 0)).toBeUndefined();
  });

  test('the key goes to the app of codes as RFC 4648 writes it', () => {
    expect(toBase32(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(toBase32(Buffer.from('foob'))).toBe('MZXW6YQ');
    expect(fromBase32(toBase32(KEY))).toEqual(KEY);
    expect(codeAddress(KEY, 'lu+1@example.com')).toBe(
      'otpauth://totp/Orkult%20equipe:lu%2B1%40example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Orkult%20equipe',
    );
  });
});

describe('a key locked for the database', () => {
  process.env.STAFF_SECRETS_KEY = Buffer.alloc(32, 'test').toString('base64');
  const sealed = new Sealed();

  test('opens only for the person it was locked for, and only unchanged', () => {
    const locked = sealed.seal(KEY, 'lu');
    expect(sealed.open(locked, 'lu')).toEqual(KEY);
    expect(locked.includes(KEY)).toBe(false);
    expect(sealed.seal(KEY, 'lu')).not.toEqual(locked);
    expect(() => sealed.open(locked, 'duda')).toThrow();
    locked[locked.length - 1] = (locked.at(-1) ?? 0) ^ 1;
    expect(() => sealed.open(locked, 'lu')).toThrow();
  });
});

describe('a password easy to guess', () => {
  test.each([
    'orkult123456',
    'Senha@123456',
    'aaaaaaaaaaaaaaaa',
    'abababababab',
    '123456789012',
    'qwerty123456',
    'admin-orkult-2026',
    'Luciana.souza1',
    'flamengo1234',
  ])('"%s" is one', (password) => {
    expect(isEasyPassword(password, 'luciana.souza@example.com', 'Luciana Souza')).toBe(true);
  });

  test.each(['quintal com jabuticabeira', 'x7#pL2vq9Rw!', 'bicicleta azul na chuva'])(
    '"%s" is not',
    (password) => {
      expect(isEasyPassword(password, 'luciana.souza@example.com', 'Luciana Souza')).toBe(false);
    },
  );
});
