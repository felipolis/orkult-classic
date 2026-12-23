import { Folder } from '@orkult/contracts/messages';
import type { FolderKey } from './folder-key.ts';

export const FOLDERS: Record<FolderKey, Folder> = {
  inbox: Folder.FOLDER_INBOX,
  sent: Folder.FOLDER_SENT,
  trash: Folder.FOLDER_TRASH,
  spam: Folder.FOLDER_SPAM,
};

/** The folder Mensagens says a message is in. */
export function folderKeyOf(folder: Folder): FolderKey {
  if (folder === Folder.FOLDER_SENT) return 'sent';
  if (folder === Folder.FOLDER_TRASH) return 'trash';
  if (folder === Folder.FOLDER_SPAM) return 'spam';
  return 'inbox';
}
