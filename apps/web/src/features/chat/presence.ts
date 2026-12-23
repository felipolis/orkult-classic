import 'server-only';
import type { Card } from '@orkult/contracts/profiles';
import { getAccount } from '@/features/account/session.ts';
import { fullName } from '@/features/people/names.ts';
import { chat } from '@/server/chat.ts';
import { PRESENCE_NAMES } from './route.ts';
import type { ChatPerson, PresenceName } from './shapes.ts';

/** Of these people, those whoever is signed in sees on line, and how. Without Chat, nobody. */
export async function onLineAmong(userIds: string[]): Promise<Map<string, PresenceName>> {
  const account = await getAccount();
  if (!account || userIds.length === 0) return new Map();
  try {
    const { online } = await chat().presenceAmong({ viewerId: account.userId, userIds });
    return new Map(online.map(({ userId, presence }) => [userId, PRESENCE_NAMES[presence]]));
  } catch {
    // "chat" is a shortcut: a page shows without it.
    return new Map();
  }
}

export function chatPersonOf(card: Card): ChatPerson {
  return {
    userId: card.userId,
    firstName: card.firstName,
    name: fullName(card),
    ...(card.smallPhoto ? { photo: card.smallPhoto } : {}),
  };
}
