import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { LiveNotices } from '../live/live-notices.js';
import { TestimonialsService } from '../testimonials/testimonials.service.js';
import { ScrapStore } from '../writing/scrap-store.js';

/**
 * Listens to Contas, for who leaves (scraps and testimonials go), and to its own topic: to finish what a fall left undone,
 * and then to tell the owner's open pages, now that the scrap is surely there to be read.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;

  constructor(
    private readonly store: ScrapStore,
    private readonly people: ErasePerson,
    private readonly live: LiveNotices,
    private readonly testimonials: TestimonialsService,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('scraps', [
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case !== 'deleted') return;
          await this.people.erase(event.value.userId);
          await this.testimonials.erase(event.value.userId);
        },
      },
      {
        topic: 'scraps',
        decode: ScrapsEvent.decode,
        // Almost always written already: then this changes nothing.
        handle: async ({ event }: ScrapsEvent) => {
          if (event?.$case !== 'sent') return;
          const { scrapId, ownerId, authorId, rootId, text, rich, hidden, photoId } = event.value;
          await this.store.store({
            scrapId,
            ownerId,
            authorId,
            rootId,
            text,
            rich,
            hidden,
            ...(photoId ? { photoId } : {}),
          });
          if (!hidden) await this.live.tell(ownerId, { changed: 'scraps' });
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
  }
}
