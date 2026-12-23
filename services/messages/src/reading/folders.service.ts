import { Injectable } from '@nestjs/common';
import {
  Folder,
  type Heading,
  type ListMessagesRequest,
  type ListMessagesResponse,
  type Message,
} from '@orkult/contracts/messages';
import { render } from '@orkult/formatting';
import { Cassandra, LiveNotices } from '@orkult/service-kit';
import { type FolderName, isLast, person, sentAt, uuid } from '../ids.js';
import { type FolderRow, folderRow, MessageStore } from '../writing/message-store.js';

type Page = NonNullable<ListMessagesRequest['page']>;
type Copy = { folder: FolderName | null; read: boolean };

const NAME_OF: Record<
  Exclude<Folder, Folder.FOLDER_UNSPECIFIED | Folder.UNRECOGNIZED>,
  FolderName
> = {
  [Folder.FOLDER_INBOX]: 'inbox',
  [Folder.FOLDER_SENT]: 'sent',
  [Folder.FOLDER_TRASH]: 'trash',
  [Folder.FOLDER_SPAM]: 'spam',
};
const FOLDER_OF: Record<FolderName, Folder> = {
  inbox: Folder.FOLDER_INBOX,
  sent: Folder.FOLDER_SENT,
  trash: Folder.FOLDER_TRASH,
  spam: Folder.FOLDER_SPAM,
};
/** Copies asked about at once. */
const AT_ONCE = 100;

export function folderName(folder: Folder): FolderName | undefined {
  return NAME_OF[folder as keyof typeof NAME_OF];
}

/**
 * Reads the folders. Each page is one slice of one partition, already in order, checked against
 * the row of each copy: a line that a fall left behind is never shown, and is put right.
 */
@Injectable()
export class FoldersService {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly store: MessageStore,
    private readonly live: LiveNotices,
  ) {}

  private get client() {
    return this.cassandra.client;
  }

  async list(
    ownerId: string,
    folder: FolderName,
    size: number,
    page: Page,
  ): Promise<ListMessagesResponse> {
    const partition = [person(ownerId), folder];
    const where = 'WHERE owner_id = ? AND folder = ?';
    const slice = async (condition: string, params: unknown[], ascending: boolean) => {
      const { rows } = await this.client.execute(
        `SELECT * FROM by_folder ${where} ${condition}
         ${ascending ? 'ORDER BY message_id ASC' : ''} LIMIT ${size + 1}`,
        [...partition, ...params],
      );
      const lines = rows.map(folderRow);
      const more = lines.length > size;
      const kept = lines.slice(0, size);
      return { lines: ascending ? kept.reverse() : kept, more };
    };
    const { lines, hasNewer, hasOlder } = await (async () => {
      switch (page.$case) {
        case 'newest': {
          const { lines, more } = await slice('', [], false);
          return { lines, hasNewer: false, hasOlder: more };
        }
        case 'olderThan': {
          const { lines, more } = await slice('AND message_id < ?', [uuid(page.value)], false);
          return { lines, hasNewer: true, hasOlder: more };
        }
        case 'newerThan': {
          const { lines, more } = await slice('AND message_id > ?', [uuid(page.value)], true);
          return { lines, hasNewer: more, hasOlder: true };
        }
        case 'oldest': {
          const { lines, more } = await slice('', [], true);
          return { lines, hasNewer: more, hasOlder: false };
        }
      }
    })();
    const copies = await this.copies(
      ownerId,
      lines.map(({ messageId }) => messageId),
    );
    const shown: Heading[] = [];
    for (const line of lines) {
      const copy = copies.get(line.messageId);
      if (copy?.folder === folder) shown.push(heading(line, copy.read));
      else await this.putRight(ownerId, folder, line, copy);
    }
    return { messages: shown, hasNewer, hasOlder };
  }

  /** "marcar como lida": the owner's other pages show the unread ones that are left. */
  async markRead(ownerId: string, messageIds: string[]): Promise<void> {
    const done = await Promise.all(messageIds.map((id) => this.store.markRead(ownerId, id)));
    if (done.some(Boolean)) await this.live.tell(ownerId, { changed: 'messages' });
  }

  /** "apagar", from the folder the owner looked at; their other pages are drawn again. */
  async delete(ownerId: string, from: FolderName, messageIds: string[]): Promise<number> {
    const done = await Promise.all(messageIds.map((id) => this.store.delete(ownerId, from, id)));
    const deleted = done.filter(Boolean).length;
    if (deleted > 0) await this.live.tell(ownerId, { changed: 'messages' });
    return deleted;
  }

  /** One message of the owner's; opened from the inbox, it is read from then on, unless only looked at. */
  async open(
    ownerId: string,
    messageId: string,
    { keepUnread }: { keepUnread: boolean },
  ): Promise<Message | undefined> {
    const copy = (await this.copies(ownerId, [messageId])).get(messageId);
    if (!copy?.folder) return undefined;
    const line = await this.store.line(ownerId, copy.folder, messageId);
    if (!line) return undefined;
    let { read } = copy;
    if (!read && !keepUnread && (await this.store.markRead(ownerId, messageId))) {
      read = true;
      // The owner's other pages show one unread fewer.
      await this.live.tell(ownerId, { changed: 'messages' });
    }
    return {
      heading: heading(line, read),
      folder: FOLDER_OF[copy.folder],
      html: render(line.body, false),
    };
  }

  /**
   * The copies not read yet, each checked against its row: an id that a fall left behind in
   * "unread" is not counted, and is taken away.
   */
  async countUnread(ownerId: string): Promise<number> {
    const owner = person(ownerId);
    const ids: string[] = [];
    let pageState: string | undefined;
    do {
      const result = await this.client.execute(
        'SELECT message_id FROM unread WHERE owner_id = ?',
        [owner],
        { fetchSize: 1_000, pageState },
      );
      for (const row of result.rows) ids.push(row.get('message_id').toString());
      pageState = result.pageState;
    } while (pageState);
    const copies = await this.copies(ownerId, ids);
    // An id whose copy has no row yet is still being written: neither counted nor taken away.
    const unread = ids.filter((id) => {
      const copy = copies.get(id);
      return copy?.folder === 'inbox' && !copy.read;
    });
    const left = ids.filter((id) => copies.has(id) && !unread.includes(id));
    await Promise.all(
      left.map((id) =>
        this.client.execute('DELETE FROM unread WHERE owner_id = ? AND message_id = ?', [
          owner,
          uuid(id),
        ]),
      ),
    );
    return unread.length;
  }

  private async copies(ownerId: string, messageIds: string[]): Promise<Map<string, Copy>> {
    const found = new Map<string, Copy>();
    for (let from = 0; from < messageIds.length; from += AT_ONCE) {
      const { rows } = await this.client.execute(
        'SELECT message_id, folder, read FROM copies WHERE owner_id = ? AND message_id IN ?',
        [person(ownerId), messageIds.slice(from, from + AT_ONCE).map(uuid)],
      );
      for (const row of rows) {
        found.set(row.get('message_id').toString(), {
          folder: row.get('folder') as FolderName | null,
          read: row.get('read') === true,
        });
      }
    }
    return found;
  }

  /**
   * A line whose copy is elsewhere: a move that a fall left halfway is finished, and a line whose copy is gone goes too. A copy still being written has no row yet: left alone.
   */
  private async putRight(
    ownerId: string,
    folder: FolderName,
    line: FolderRow,
    copy: Copy | undefined,
  ): Promise<void> {
    if (!copy) return;
    if (isLast(copy.folder) && !isLast(folder)) {
      await this.store.finishMove({ ownerId, ...line }, folder, copy.folder);
      return;
    }
    await this.client.execute(
      'DELETE FROM by_folder WHERE owner_id = ? AND folder = ? AND message_id = ?',
      [person(ownerId), folder, uuid(line.messageId)],
    );
  }
}

function heading(line: FolderRow, read: boolean): Heading {
  return {
    id: line.messageId,
    senderId: line.senderId,
    toIds: line.addressedIds,
    toCount: line.addressedCount,
    ...(line.communityId ? { communityId: line.communityId } : {}),
    subject: line.subject,
    sentAt: sentAt(line.messageId),
    read,
    ...(line.notice ? { notice: line.notice } : {}),
  };
}
