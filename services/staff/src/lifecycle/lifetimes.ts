const HOUR_MS = 60 * 60 * 1000;

/** The link of an e-mail. It may not outlive the topic "staff.emails", which keeps a day. */
export const EMAILED_LINK_MS = 24 * HOUR_MS;
/** The link a command shows to whoever runs the server, who opens it right away. */
export const PRINTED_LINK_MS = HOUR_MS;
/** An e-mail that only informs is no longer news after this. */
export const NOTICE_MS = 24 * HOUR_MS;

/** NIST SP 800-63B-4 allows a day, and an hour without use, to who proves two things. */
export const SESSION_MS = 12 * HOUR_MS;
export const IDLE_MINUTES = 60;
