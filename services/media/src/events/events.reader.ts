import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { MediaEvent } from '@orkult/contracts/media-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { ContentKind } from '@orkult/contracts/reports';
import { erasureReceipts, type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { PhotosService } from '../photos/photos.service.js';
import { UploadService } from '../photos/upload.service.js';

/**
 * Listens to Contas, for who leaves; to Moderação, for what the staff decide about a photo; and to
 * its own topic: the worker of photos reads each file that arrived and makes its photo ready. A
 * second reading of the same event changes nothing.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('media');

  constructor(
    private readonly people: ErasePerson,
    private readonly uploads: UploadService,
    private readonly photos: PhotosService,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('media', [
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
        topic: 'moderation',
        decode: ModerationEvent.decode,
        handle: async ({ event }: ModerationEvent) => {
          if (event?.$case === 'removed') {
            const { content } = event.value;
            if (content?.kind === ContentKind.CONTENT_KIND_PHOTO) {
              await this.photos.removeByStaff(content.id);
            }
          } else if (event?.$case === 'marked') {
            const { content, unsafe } = event.value;
            if (content?.kind === ContentKind.CONTENT_KIND_PHOTO) {
              await this.photos.mark(content.id, unsafe);
            }
          }
        },
      },
      {
        topic: 'media',
        decode: MediaEvent.decode,
        handle: async ({ event }: MediaEvent) => {
          if (event?.$case === 'uploaded') await this.uploads.process(event.value.photoId);
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }
}
