import 'server-only';
import type { Card } from '@orkult/contracts/profiles';
import { getAccount } from '../account/session.ts';
import { fullName } from '../people/names.ts';
import { chat } from '../server/chat.ts';
import type { ChatPerson } from './shapes.ts';

/** Of these people, those whoever is signed in sees on line. Without Chat, nobody. */
export async function onLineAmong(userIds: string[]): Promise<Set<string>> {
  const account = await getAccount();
  if (!account || userIds.length === 0) return new Set();
  try {
    const { online } = await chat().presenceAmong({ viewerId: account.userId, userIds });
    return new Set(online.map(({ userId }) => userId));
  } catch {
    // "chat" is a shortcut: a page shows without it.
    return new Set();
  }
}

/** Whether the profile shows "chat": the owner is on line for whoever looks. */
export async function chatsWith(userId: string): Promise<boolean> {
  return (await onLineAmong([userId])).has(userId);
}

export function chatPersonOf(card: Card): ChatPerson {
  return {
    userId: card.userId,
    firstName: card.firstName,
    name: fullName(card),
    ...(card.smallPhoto ? { photo: card.smallPhoto } : {}),
  };
}
