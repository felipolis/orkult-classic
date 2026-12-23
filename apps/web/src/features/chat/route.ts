import 'server-only';
import { Choice, Presence } from '@orkult/contracts/chat';
import { cardsOf } from '@/features/people/person.ts';
import { chatPersonOf } from './presence.ts';
import type { ChatPerson, ChoiceName, PresenceName } from './shapes.ts';

/** These people as the chat shows them, in this order, without whoever has no profile. */
export async function chatPeople(userIds: string[]): Promise<Map<string, ChatPerson>> {
  const cards = userIds.length === 0 ? [] : await cardsOf(userIds);
  return new Map(cards.map((card) => [card.userId, chatPersonOf(card)]));
}

export const PRESENCE_NAMES: Record<Presence, PresenceName> = {
  [Presence.PRESENCE_UNSPECIFIED]: 'offline',
  [Presence.PRESENCE_OFFLINE]: 'offline',
  [Presence.PRESENCE_AVAILABLE]: 'available',
  [Presence.PRESENCE_AWAY]: 'away',
  [Presence.PRESENCE_BUSY]: 'busy',
  [Presence.UNRECOGNIZED]: 'offline',
};

export const CHOICE_NAMES: Record<Choice, ChoiceName> = {
  [Choice.CHOICE_UNSPECIFIED]: 'available',
  [Choice.CHOICE_AVAILABLE]: 'available',
  [Choice.CHOICE_BUSY]: 'busy',
  [Choice.CHOICE_OFFLINE]: 'offline',
  [Choice.UNRECOGNIZED]: 'available',
};

export const CHOICE_OF: Record<ChoiceName, Choice> = {
  available: Choice.CHOICE_AVAILABLE,
  busy: Choice.CHOICE_BUSY,
  offline: Choice.CHOICE_OFFLINE,
};
