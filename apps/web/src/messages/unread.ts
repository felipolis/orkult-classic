import 'server-only';
import { cache } from 'react';
import { messages } from '../server/messages.ts';

/**
 * How many messages are waiting unread, asked once per page however many places show it. Without an answer from Mensagens the page still shows,
 * without that number.
 */
export const unreadMessages = cache(async (userId: string): Promise<number | undefined> => {
  try {
    const { unread } = await messages().countUnread({ ownerId: userId });
    return unread;
  } catch {
    return undefined;
  }
});
