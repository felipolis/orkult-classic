/** Rules about the chat that the site and Chat check alike. */

/** Letters in one line. Inferred: no source of 2008. */
export const MAX_CHAT_LINE = 2_000;
/** Against robots: lines one person may send in a minute. Inferred. */
export const CHAT_LINES_PER_MINUTE = 20;
/** Lines a window shows when it opens, and each time it is scrolled back. */
export const CHAT_LINES_SHOWN = 50;
/** Friends the chat list ranks on its own. Inferred. */
export const CHAT_LIST_SIZE = 50;
/** Lines are kept this long. Inferred. */
export const CHAT_KEEP_DAYS = 365;

/** Each open page says it is still there this often… */
export const KEEP_ONLINE_EVERY_SECONDS = 60;
/** …and without a word for this long, its person is off line. */
export const ONLINE_FOR_SECONDS = 150;
/** Idle this long, someone available shows as away. Inferred. */
export const AWAY_AFTER_SECONDS = 10 * 60;
