import { randomUUIDv7 } from 'node:crypto';
import { types } from 'cassandra-driver';

/** A version 7 uuid starts with the moment it was made, so newer messages sort after older ones. */
export function newMessageId(): string {
  return randomUUIDv7();
}

/** The moment, in milliseconds, written in the first 48 bits of the id. */
export function sentAt(messageId: string): number {
  return Number.parseInt(messageId.replaceAll('-', '').slice(0, 12), 16);
}

export const person = (id: string): types.Long => types.Long.fromString(id);
export const uuid = (id: string): types.Uuid => types.Uuid.fromString(id);

/** How folders are written in the tables. */
export type FolderName = 'inbox' | 'sent' | 'trash' | 'spam';
/** Where a copy stays only TRASH_DAYS, and from where deleting it is for good. */
export type LastFolder = 'trash' | 'spam';
export const FOLDERS: readonly FolderName[] = ['inbox', 'sent', 'trash', 'spam'];

export function isLast(folder: FolderName | null): folder is LastFolder {
  return folder === 'trash' || folder === 'spam';
}
