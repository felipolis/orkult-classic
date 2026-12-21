import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { AppsAnnouncement } from '@orkult/contracts/apps-events';
import { CommunityEvent } from '@orkult/contracts/communities-events';
import { ProfileEvent } from '@orkult/contracts/profiles-events';
import { erasureReceipts, type Repetition, readEvents } from '@orkult/service-kit';
import { appOf, communityOf, goneOf, personOf, topicOf } from './documents.js';
import { Indexer } from './indexer.js';

/**
 * Keeps the indexes up to date: Perfil tells what of each profile everyone sees, Contas who
 * left, Comunidades each community and topic, in order, keyed by the community, and Apps what
 * enters and leaves the directory.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('search');

  constructor(private readonly indexer: Indexer) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('search', [
      {
        topic: 'profiles',
        decode: ProfileEvent.decode,
        handle: async ({ event }: ProfileEvent) => {
          if (event?.$case === 'searchable') await this.indexer.put(personOf(event.value));
        },
      },
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          // Removed by the staff: out of the search at once, and for good.
          if (event?.$case !== 'deleted' && event?.$case !== 'removed') return;
          await this.indexer.put(goneOf('people', event.value.userId));
          if (event.$case === 'deleted') await this.receipts.confirm(event.value.userId);
        },
      },
      {
        topic: 'communities',
        decode: CommunityEvent.decode,
        handle: ({ event }: CommunityEvent) => this.community(event),
      },
      {
        topic: 'apps',
        decode: AppsAnnouncement.decode,
        handle: async ({ announcement }: AppsAnnouncement) => {
          if (announcement?.$case === 'listed') await this.indexer.put(appOf(announcement.value));
          // Taken down, or its developer left: out of the directory for good.
          if (announcement?.$case === 'unlisted') {
            await this.indexer.put(goneOf('apps', announcement.value.appId));
          }
        },
      },
    ]);
  }

  private async community(event: CommunityEvent['event']): Promise<void> {
    switch (event?.$case) {
      case 'community':
        await this.indexer.put(communityOf(event.value));
        return;
      case 'communityGone':
        await this.indexer.put(goneOf('communities', event.value.communityId));
        return;
      case 'topic':
        await this.indexer.put(topicOf(event.value));
        return;
      case 'topicGone':
        await this.indexer.put(goneOf('topics', event.value.topicId));
        return;
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }
}
