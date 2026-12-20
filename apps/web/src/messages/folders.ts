import { Folder } from '@orkult/contracts/messages';

/** The three folders, as the addresses name them. */
export type FolderKey = 'inbox' | 'sent' | 'trash';

export const FOLDERS: Record<FolderKey, Folder> = {
  inbox: Folder.FOLDER_INBOX,
  sent: Folder.FOLDER_SENT,
  trash: Folder.FOLDER_TRASH,
};

/** The folder an address or a form names; the inbox when it names none. */
export function folderNamed(text: string | undefined): FolderKey {
  return text === 'sent' || text === 'trash' ? text : 'inbox';
}

/** The folder Mensagens says a message is in. */
export function folderKeyOf(folder: Folder): FolderKey {
  if (folder === Folder.FOLDER_SENT) return 'sent';
  if (folder === Folder.FOLDER_TRASH) return 'trash';
  return 'inbox';
}
