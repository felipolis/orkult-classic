import { Injectable } from '@nestjs/common';
import { MAX_NAMED_RECIPIENTS, TRASH_DAYS } from '@orkult/contracts/message-rules';
import type { Notice } from '@orkult/contracts/messages';
import { Cassandra } from '@orkult/service-kit';
import type { types } from 'cassandra-driver';
import { FOLDERS, type FolderName, isLast, type LastFolder, person, uuid } from '../ids.js';

/** A message as it was sent, the same in every copy. */
export type Letter = {
  messageId: string;
  senderId: string;
  /** Whom the sender wrote to: the sent copy names them. */
  addressedIds: string[];
  /** Who gets a copy: those addressed, but not whoever ignores the sender. */
  recipientIds: string[];
  communityId?: string;
  subject: string;
  body: string;
  /** A notice of Orkult itself about the sender: no subject nor body. */
  notice?: Notice;
};

/** One line of a folder, as it is kept. */
export type FolderRow = Omit<Letter, 'recipientIds' | 'addressedIds'> & {
  addressedIds: string[];
  addressedCount: number;
};

const TRASH_SECONDS = TRASH_DAYS * 24 * 60 * 60;
/** Copies written at once, so a thousand of them do not wait for each other one by one. */
const AT_ONCE = 50;

/**
 * Writes, moves and removes the copies of messages. Each step may run twice, or at the same time
 * from two places, and a copy still ends up once, in one folder: the row of "copies" decides,
 * with a lock only one of them wins, and the folders follow it.
 */
@Injectable()
export class MessageStore {
  constructor(private readonly cassandra: Cassandra) {}

  private get client() {
    return this.cassandra.client;
  }

  /** The whole message: who sent it, the sender's copy and a copy for each one it goes to. */
  async deliver(letter: Letter): Promise<void> {
    if (!(await this.recordSent(letter))) return;
    await this.storeCopy(letter.senderId, 'sent', letter);
    for (let from = 0; from < letter.recipientIds.length; from += AT_ONCE) {
      await Promise.all(
        letter.recipientIds
          .slice(from, from + AT_ONCE)
          .map((recipientId) => this.storeCopy(recipientId, 'inbox', letter)),
      );
    }
    // The sender may have left while the copies were being written: then they go with them.
    if (await this.isErased(letter.senderId)) await this.removeEverywhere(letter);
  }

  /** A notice of Orkult itself: only in the inbox of whom it is for, never in "enviadas". */
  async deliverNotice(letter: Letter): Promise<void> {
    if (!(await this.recordSent(letter))) return;
    for (const recipientId of letter.recipientIds) {
      await this.storeCopy(recipientId, 'inbox', letter);
    }
    if (await this.isErased(letter.senderId)) await this.removeEverywhere(letter);
  }

  /** The sender's own copy, in "enviadas": written before the site is answered. */
  async deliverToSender(letter: Letter): Promise<void> {
    if (!(await this.recordSent(letter))) return;
    await this.storeCopy(letter.senderId, 'sent', letter);
  }

  /**
   * Keeps who got a copy, so leaving Orkult takes every copy along. A send tried again may name
   * other people than the first try did: both lists are kept. False when the sender left: then
   * nothing of the message stays.
   */
  private async recordSent(letter: Letter): Promise<boolean> {
    const sender = person(letter.senderId);
    const id = uuid(letter.messageId);
    if (await this.isErased(letter.senderId)) return false;
    // One partition, so both land together: the row exists even when nobody got a copy.
    await this.client.batch(
      [
        {
          query: 'INSERT INTO by_sender (sender_id, message_id) VALUES (?, ?)',
          params: [sender, id],
        },
        {
          query:
            'UPDATE by_sender SET recipient_ids = recipient_ids + ? WHERE sender_id = ? AND message_id = ?',
          params: [letter.recipientIds.map(person), sender, id],
        },
      ],
      { prepare: true },
    );
    // Leaving may have read this person's messages just before the row was written.
    if (!(await this.isErased(letter.senderId))) return true;
    await this.removeEverywhere(letter);
    await this.client.execute('DELETE FROM by_sender WHERE sender_id = ? AND message_id = ?', [
      sender,
      id,
    ]);
    return false;
  }

  /** Whether the message was ever recorded: then it was sent already, or is being written. */
  async wasSent(senderId: string, messageId: string): Promise<boolean> {
    const { rowLength } = await this.client.execute(
      'SELECT message_id FROM by_sender WHERE sender_id = ? AND message_id = ?',
      [person(senderId), uuid(messageId)],
    );
    return rowLength > 0;
  }

  /**
   * Puts one copy in its first folder, unless it was deleted for good or one of the two left.
   * The folder's line goes first and the row that decides last: whoever finds the decision
   * already taken, because the copy was moved meanwhile, takes its line away again.
   */
  private async storeCopy(ownerId: string, folder: 'inbox' | 'sent', letter: Letter) {
    const owner = person(ownerId);
    const id = uuid(letter.messageId);
    if (await this.isGone(ownerId, letter)) return;
    await this.client.execute(
      `INSERT INTO by_folder (owner_id, folder, message_id, sender_id, addressed_ids,
         addressed_count, community_id, subject, body, notice_kind, notice_detail, notice_target)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        owner,
        folder,
        id,
        person(letter.senderId),
        // The members of a community are named by the community, never one by one.
        letter.communityId ? [] : letter.addressedIds.slice(0, MAX_NAMED_RECIPIENTS).map(person),
        letter.addressedIds.length,
        letter.communityId ? person(letter.communityId) : null,
        letter.subject,
        letter.body,
        ...noticeCells(letter.notice),
      ],
    );
    if (folder === 'inbox') {
      await this.client.execute('INSERT INTO unread (owner_id, message_id) VALUES (?, ?)', [
        owner,
        id,
      ]);
    }
    const decided = await this.client.execute(
      'UPDATE copies SET folder = ?, read = ? WHERE owner_id = ? AND message_id = ? IF folder = null',
      [folder, folder === 'sent', owner, id],
    );
    if (!decided.wasApplied() && decided.first()?.get('folder') !== folder) {
      await this.client.execute(
        'DELETE FROM by_folder WHERE owner_id = ? AND folder = ? AND message_id = ?',
        [owner, folder, id],
      );
    }
    // A deletion, or someone leaving, may have passed between the first look and the writing.
    if (await this.isGone(ownerId, letter)) await this.removeForGood(ownerId, letter.messageId);
  }

  /** "marcar como lida": only a copy in the inbox is ever unread. */
  async markRead(ownerId: string, messageId: string): Promise<boolean> {
    const changed = await this.client.execute(
      'UPDATE copies SET read = true WHERE owner_id = ? AND message_id = ? IF folder = ? AND read = false',
      [person(ownerId), uuid(messageId), 'inbox'],
    );
    await this.client.execute('DELETE FROM unread WHERE owner_id = ? AND message_id = ?', [
      person(ownerId),
      uuid(messageId),
    ]);
    return changed.wasApplied();
  }

  /**
   * "apagar": from the inbox or the sent ones, the copy goes to the trash, where it stays for
   * TRASH_DAYS; from the trash, or the "spam" folder, it goes for good. Only a copy still in the
   * folder the owner looked at: false when there was none, or another request moved it first.
   */
  async delete(ownerId: string, from: FolderName, messageId: string): Promise<boolean> {
    const owner = person(ownerId);
    const id = uuid(messageId);
    const { rows } = await this.client.execute(
      'SELECT folder FROM copies WHERE owner_id = ? AND message_id = ?',
      [owner, id],
    );
    const folder = rows[0]?.get('folder') as FolderName | null | undefined;
    if (!folder || folder !== from) return false;
    if (isLast(folder)) {
      await this.removeForGood(ownerId, messageId);
      return true;
    }
    return this.move(ownerId, folder, 'trash', messageId);
  }

  /** To the trash or the "spam" folder: false when the copy was not there, or no longer is. */
  async move(
    ownerId: string,
    from: 'inbox' | 'sent',
    to: LastFolder,
    messageId: string,
  ): Promise<boolean> {
    const line = await this.line(ownerId, from, messageId);
    if (!line) return false;
    const moved = await this.client.execute(
      `UPDATE copies USING TTL ${TRASH_SECONDS} SET folder = ?, read = true
       WHERE owner_id = ? AND message_id = ? IF folder = ?`,
      [to, person(ownerId), uuid(messageId), from],
    );
    // Moved meanwhile by another request: that one finishes the move.
    if (!moved.wasApplied()) return false;
    await this.finishMove(line, from, to);
    return true;
  }

  /**
   * The folders follow a copy the row of "copies" already moved. Also run when a folder shows a
   * line whose copy is in the trash or in "spam": a fall left the move halfway.
   */
  async finishMove(
    line: FolderRow & { ownerId: string },
    from: 'inbox' | 'sent',
    to: LastFolder,
  ): Promise<void> {
    const owner = person(line.ownerId);
    const id = uuid(line.messageId);
    await this.client.execute(
      `INSERT INTO by_folder (owner_id, folder, message_id, sender_id, addressed_ids,
         addressed_count, community_id, subject, body, notice_kind, notice_detail, notice_target)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) USING TTL ${TRASH_SECONDS}`,
      [
        owner,
        to,
        id,
        person(line.senderId),
        line.addressedIds.map(person),
        line.addressedCount,
        line.communityId ? person(line.communityId) : null,
        line.subject,
        line.body,
        ...noticeCells(line.notice),
      ],
    );
    await Promise.all([
      this.client.execute(
        'DELETE FROM by_folder WHERE owner_id = ? AND folder = ? AND message_id = ?',
        [owner, from, id],
      ),
      this.client.execute('DELETE FROM unread WHERE owner_id = ? AND message_id = ?', [owner, id]),
    ]);
  }

  /** Marked first: a copy of its event that arrives late finds the mark and writes nothing. */
  async removeForGood(ownerId: string, messageId: string): Promise<void> {
    const owner = person(ownerId);
    const id = uuid(messageId);
    await this.client.execute('INSERT INTO deleted (owner_id, message_id) VALUES (?, ?)', [
      owner,
      id,
    ]);
    await Promise.all([
      this.client.execute('DELETE FROM copies WHERE owner_id = ? AND message_id = ?', [owner, id]),
      this.client.execute('DELETE FROM unread WHERE owner_id = ? AND message_id = ?', [owner, id]),
      ...FOLDERS.map((folder) =>
        this.client.execute(
          'DELETE FROM by_folder WHERE owner_id = ? AND folder = ? AND message_id = ?',
          [owner, folder, id],
        ),
      ),
    ]);
  }

  /** Every copy of a message, the sender's too. */
  async removeEverywhere({
    senderId,
    messageId,
    recipientIds,
  }: Pick<Letter, 'senderId' | 'messageId' | 'recipientIds'>): Promise<void> {
    const owners = [senderId, ...recipientIds];
    for (let from = 0; from < owners.length; from += AT_ONCE) {
      await Promise.all(
        owners.slice(from, from + AT_ONCE).map((owner) => this.removeForGood(owner, messageId)),
      );
    }
  }

  /** The staff removed a message: whoever got a copy, or sent it, has it no more. */
  async removedByStaff(senderId: string, messageId: string): Promise<void> {
    const { rows } = await this.client.execute(
      'SELECT recipient_ids FROM by_sender WHERE sender_id = ? AND message_id = ?',
      [person(senderId), uuid(messageId)],
    );
    const found = rows[0];
    if (!found) return;
    const recipientIds = ((found.get('recipient_ids') as types.Long[] | null) ?? []).map(String);
    await this.removeEverywhere({ senderId, messageId, recipientIds });
  }

  async line(
    ownerId: string,
    folder: FolderName,
    messageId: string,
  ): Promise<(FolderRow & { ownerId: string }) | undefined> {
    const { rows } = await this.client.execute(
      'SELECT * FROM by_folder WHERE owner_id = ? AND folder = ? AND message_id = ?',
      [person(ownerId), folder, uuid(messageId)],
    );
    return rows[0] && { ownerId, ...folderRow(rows[0]) };
  }

  private async isErased(userId: string): Promise<boolean> {
    const { rowLength } = await this.client.execute(
      'SELECT user_id FROM erased_users WHERE user_id = ?',
      [person(userId)],
    );
    return rowLength > 0;
  }

  private async isGone(ownerId: string, letter: Letter): Promise<boolean> {
    const [deleted, erased] = await Promise.all([
      this.client.execute('SELECT owner_id FROM deleted WHERE owner_id = ? AND message_id = ?', [
        person(ownerId),
        uuid(letter.messageId),
      ]),
      this.client.execute('SELECT user_id FROM erased_users WHERE user_id IN ?', [
        [...new Set([ownerId, letter.senderId])].map(person),
      ]),
    ]);
    return deleted.rowLength > 0 || erased.rowLength > 0;
  }
}

function noticeCells(notice: Notice | undefined): (string | null)[] {
  return notice ? [notice.kind, notice.detail, notice.target] : [null, null, null];
}

export function folderRow(row: types.Row): FolderRow {
  const communityId = row.get('community_id') as types.Long | null;
  const kind = row.get('notice_kind') as string | null;
  return {
    messageId: row.get('message_id').toString(),
    senderId: row.get('sender_id').toString(),
    addressedIds: ((row.get('addressed_ids') as types.Long[] | null) ?? []).map(String),
    addressedCount: row.get('addressed_count') ?? 0,
    ...(communityId ? { communityId: communityId.toString() } : {}),
    subject: row.get('subject') ?? '',
    body: row.get('body') ?? '',
    ...(kind
      ? {
          notice: {
            kind,
            detail: row.get('notice_detail') ?? '',
            target: row.get('notice_target') ?? '',
          },
        }
      : {}),
  };
}
