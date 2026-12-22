import type { Limit } from '@orkult/service-kit';

const MINUTE_S = 60;

// Without Redis nobody comes in: the panel can wait, and a door without these can be guessed.

/** Tried on one address of e-mail from one place. Coming in starts the count again. */
export const ATTEMPTS_FROM_ONE_PLACE: Limit = {
  name: 'staff:attempts-from-one-place',
  times: 10,
  everySeconds: 15 * MINUTE_S,
  withoutRedis: 'refuse',
};

/** Tried on one address of e-mail from anywhere, against someone who uses many places. */
export const ATTEMPTS_FROM_ANYWHERE: Limit = {
  name: 'staff:attempts-from-anywhere',
  times: 100,
  everySeconds: 15 * MINUTE_S,
  withoutRedis: 'refuse',
};

/**
 * Codes tried with the right password. A code has a million possibilities and two count at a
 * time: at this pace, guessing one would take years.
 */
export const CODES: Limit = {
  name: 'staff:codes',
  times: 10,
  everySeconds: 60 * MINUTE_S,
  withoutRedis: 'refuse',
};

/** The e-mail that somebody may know the password: one is enough. */
export const WRONG_CODE_EMAILS: Limit = {
  name: 'staff:wrong-code-emails',
  times: 1,
  everySeconds: 60 * MINUTE_S,
};
