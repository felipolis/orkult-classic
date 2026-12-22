/** The languages Orkult speaks. The first one is used when nothing else is known. */
export const languages = ['pt-BR', 'en'] as const;
export type Language = (typeof languages)[number];

export const MAX_EMAIL_LENGTH = 254;

/**
 * The mailbox an address reaches, to count what it receives: "ana+1@" and "ana+2@" are usually
 * the same one. Never to write to, nor to tell accounts apart.
 */
export function mailboxOf(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/\+[^@]*@/, '@');
}

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

/** The cookie that carries the session, read by the site and by Tempo real. */
export const SESSION_COOKIE = 'session';

/**
 * Set by the browser itself, so times are written as its clock shows them: by the site and by
 * the staff's panel, each for itself.
 */
export const TIME_ZONE_COOKIE = 'time-zone';
