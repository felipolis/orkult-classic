import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { MessagesEvent, NoticeSent } from '@orkult/contracts/messages-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { ContentKind } from '@orkult/contracts/reports';
import { erasureReceipts, LiveNotices, type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { MessageStore } from '../writing/message-store.js';

/**
 * Listens to Contas, for who leaves, and to its own topic: to write the copies of a message to
 * many, to finish what a fall left undone, and then to tell the open pages of those it went to,
 * now that their copy is surely there to be read. Also to Notificações, for the notices that go to
 * someone's inbox, and to Moderação, for the messages the staff remove.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('messages');

  constructor(
    private readonly store: MessageStore,
    private readonly people: ErasePerson,
    private readonly live: LiveNotices,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('messages', [
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case !== 'deleted') return;
          await this.people.erase(event.value.userId);
          await this.receipts.confirm(event.value.userId);
        },
      },
      {
        topic: 'messages',
        decode: MessagesEvent.decode,
        handle: async ({ event }: MessagesEvent) => {
          if (event?.$case !== 'sent') return;
          const { messageId, senderId, addressedIds, recipientIds, communityId, subject, body } =
            event.value;
          await this.store.deliver({
            messageId,
            senderId,
            addressedIds,
            recipientIds,
            ...(communityId ? { communityId } : {}),
            subject,
            body,
          });
          await this.live.tellAll(recipientIds, { changed: 'messages' });
        },
      },
      {
        topic: 'moderation',
        decode: ModerationEvent.decode,
        handle: async ({ event }: ModerationEvent) => {
          const content = event?.$case === 'removed' ? event.value.content : undefined;
          // Without an author, the sender left, and every copy with them.
          if (content?.kind !== ContentKind.CONTENT_KIND_MESSAGE || !content.authorId) return;
          await this.store.removedByStaff(content.authorId, content.id);
        },
      },
      {
        topic: 'messages.notices',
        decode: NoticeSent.decode,
        handle: async ({ messageId, senderId, recipientId, ...notice }: NoticeSent) => {
          await this.store.deliverNotice({
            messageId,
            senderId,
            addressedIds: [recipientId],
            recipientIds: [recipientId],
            subject: '',
            body: '',
            notice,
          });
          await this.live.tell(recipientId, { changed: 'messages' });
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }
}
