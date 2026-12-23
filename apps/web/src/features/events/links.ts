import type { AnswerName } from './guests.ts';

/** "Meus eventos", or someone else's, from the week that starts on a day (YYYY-MM-DD). */
export function eventsLink(uid?: string, from?: string): string {
  const query = new URLSearchParams();
  if (uid) query.set('uid', uid);
  if (from) query.set('from', from);
  const text = query.toString();
  return text ? `/events?${text}` : '/events';
}

/** The page of an event: the address the e-mails of Eventos carry too. */
export function eventLink(eventId: string): string {
  return `/event?id=${eventId}`;
}

/** Everyone who gave one answer, a page at a time. */
export function guestsLink(eventId: string, answer: AnswerName, page = 1): string {
  return `/event/guests?id=${eventId}&answer=${answer}${page > 1 ? `&page=${page}` : ''}`;
}

export function editEventLink(eventId: string): string {
  return `/event/edit?id=${eventId}`;
}
