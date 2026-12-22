/** Rules about events that the site and Eventos check alike. None has a source of 2008. */

/** Inferred, as long as a community's name. */
export const MAX_EVENT_TITLE = 100;
/** As long as a scrap: the 2008 scripts count to 1,024. Inferred. */
export const MAX_EVENT_DETAILS = 1_024;
/** Inferred. */
export const MAX_EVENT_ADDRESS = 200;
/** Guests one event takes, the owner among them. Inferred. */
export const MAX_EVENT_GUESTS = 500;
/** Friends invited in one go: the page lists them all, but a request takes so many. */
export const MAX_INVITED_AT_ONCE = 100;
/** Against robots: events one person may make in a day. Inferred. */
export const EVENTS_PER_DAY = 20;
/** Changes the guests are told of, by e-mail too, that one person may make in a day. Inferred. */
export const EVENT_CHANGES_PER_DAY = 30;
/** How far ahead an event may be: two years. Inferred. */
export const MOST_YEARS_AHEAD = 2;

/** A day as the form and Eventos write it. */
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** A time of day, as the form writes it. */
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
