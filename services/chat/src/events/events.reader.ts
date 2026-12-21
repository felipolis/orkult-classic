import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { FriendsEvent } from '@orkult/contracts/friends-events';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { erasureReceipts, type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { ChatListService } from '../list/chat-list.service.js';
import { RecentScraps } from '../list/recent-scraps.js';
import { PresenceService } from '../presence/presence.service.js';

/**
 * Listens to Contas, for who leaves; to Amigos, so a new friend is on the chat list at once and
 * an old one leaves it; and to Recados, for whom each person writes to.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('chat');

  constructor(
    private readonly people: ErasePerson,
    private readonly scraps: RecentScraps,
    private readonly list: ChatListService,
    private readonly presence: PresenceService,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('chat', [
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
        topic: 'friends',
        decode: FriendsEvent.decode,
        handle: async ({ event }: FriendsEvent) => {
          if (event?.$case === 'created') {
            const { requesterId, accepterId } = event.value;
            await this.list.befriended(requesterId, accepterId);
            await this.presence.tellEachOther(requesterId, accepterId);
          } else if (event?.$case === 'removed') {
            const { userId, friendId } = event.value;
            await this.list.unfriended(userId, friendId);
            await this.presence.tellEachOther(userId, friendId);
          }
        },
      },
      {
        topic: 'scraps',
        decode: ScrapsEvent.decode,
        handle: async ({ event }: ScrapsEvent) => {
          // A hidden scrap was never seen by its owner: it says nothing of a friendship.
          if (event?.$case !== 'sent' || event.value.hidden) return;
          const { scrapId, authorId, ownerId, sentAt } = event.value;
          await this.scraps.keep({ scrapId, authorId, ownerId, sentAt: new Date(sentAt) });
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }
}
