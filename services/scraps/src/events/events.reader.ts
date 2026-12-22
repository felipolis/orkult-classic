import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { ContentKind } from '@orkult/contracts/reports';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { erasureReceipts, LiveNotices, type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { PrivacyService } from '../privacy/privacy.service.js';
import { QuestionsService } from '../questions/questions.service.js';
import { SpamService } from '../spam/spam.service.js';
import { TestimonialsService } from '../testimonials/testimonials.service.js';
import { ScrapStore } from '../writing/scrap-store.js';

/**
 * Listens to Contas, for who leaves (scraps, testimonials and questions go), and to its own topic: to finish what a fall left undone,
 * and then to tell the owner's open pages, now that the scrap is surely there to be read.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('scraps');

  constructor(
    private readonly store: ScrapStore,
    private readonly people: ErasePerson,
    private readonly live: LiveNotices,
    private readonly testimonials: TestimonialsService,
    private readonly questions: QuestionsService,
    private readonly spam: SpamService,
    private readonly privacy: PrivacyService,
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
          await this.questions.erase(event.value.userId);
          await this.spam.erase(event.value.userId);
          await this.privacy.erase(event.value.userId);
          await this.receipts.confirm(event.value.userId);
        },
      },
      {
        topic: 'moderation',
        decode: ModerationEvent.decode,
        // The staff removed a reported scrap: it leaves the owner's "spam" folder too.
        handle: async ({ event }: ModerationEvent) => {
          const content = event?.$case === 'removed' ? event.value.content : undefined;
          // Without a place, the owner of the page left, and the scrap with them.
          if (content?.kind !== ContentKind.CONTENT_KIND_SCRAP || !content.placeId) return;
          await this.spam.delete(content.placeId, [content.id]);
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
    await this.receipts.close();
  }
}
