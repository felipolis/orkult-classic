/** Rules about private messages that the site and Mensagens check alike. None has a source of 2008. */

/** As long as a scrap: the text counter of the 2008 scripts counts to 1,024. Inferred. */
export const MAX_MESSAGE_LENGTH = 1_024;
/** Inferred. */
export const MAX_SUBJECT_LENGTH = 100;
/** Lines of a folder in a page. Inferred. */
export const MESSAGES_PER_PAGE = 20;
/** "apagar" and "marcar como lida" take in one page at most. */
export const MAX_MESSAGES_CHANGED = MESSAGES_PER_PAGE;
/** Against robots: messages one person may send in an hour, whatever their size. Inferred. */
export const MESSAGES_PER_HOUR = 30;
/** A message in the trash, or in the "spam" folder, goes by itself after this long. Inferred. */
export const TRASH_DAYS = 30;
/** The sent copy names whom it went to, up to this many. */
export const MAX_NAMED_RECIPIENTS = 10;
