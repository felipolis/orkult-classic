const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** How long the links work. None may outlive the topic "accounts.emails", which keeps a day. */
export const SIGN_UP_LINK_MS = DAY_MS;
export const PASSWORD_LINK_MS = HOUR_MS;

/** An e-mail that only informs is no longer news after this. */
export const NOTICE_MS = DAY_MS;

export const REMEMBERED_SESSION_MS = 30 * DAY_MS;
/** The browser forgets this one when it closes; the server, in a day. */
export const SESSION_MS = DAY_MS;

export function inFuture(durationMs: number): Date {
  return new Date(Date.now() + durationMs);
}
