import { spamLink } from '@/features/spam/links.ts';
import type { FolderKey } from './folder-key.ts';

/** "mensagens", on one of its folders: the inbox when none is named. */
export function messagesLink(folder: FolderKey = 'inbox', page?: Record<string, string>): string {
  if (folder === 'spam') return spamLink('messages', page);
  const query = new URLSearchParams({
    ...(folder === 'inbox' ? {} : { folder }),
    ...page,
  }).toString();
  return query ? `/messages?${query}` : '/messages';
}

/** One message of one's own. */
export function messageLink(messageId: string): string {
  return `/messages/read?id=${messageId}`;
}

/** Whom "escrever" starts out writing to. */
export type WriteTo =
  | { uid: string }
  | { group: string }
  | { cmm: string }
  /** "responder": to the sender of this message, with its subject. */
  | { re: string };

/** "escrever": to no one yet, or to someone already chosen. */
export function writeMessageLink(to?: WriteTo): string {
  const query = new URLSearchParams(to).toString();
  return query ? `/messages/write?${query}` : '/messages/write';
}
