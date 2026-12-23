/** The folders, as the addresses name them. "spam" is on the page "spam", with what else is. */
export type FolderKey = 'inbox' | 'sent' | 'trash' | 'spam';

/** The folder an address or a form names; the inbox when it names none. */
export function folderNamed(text: string | undefined): FolderKey {
  return text === 'sent' || text === 'trash' || text === 'spam' ? text : 'inbox';
}

/** From these a message goes for good. */
export function deletesForGood(folder: FolderKey): boolean {
  return folder === 'trash' || folder === 'spam';
}
