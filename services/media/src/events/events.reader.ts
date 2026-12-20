import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { MediaEvent } from '@orkult/contracts/media-events';
import { type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { UploadService } from '../photos/upload.service.js';

/**
 * Listens to Contas, for who leaves, and to its own topic: the worker of photos reads each file
 * that arrived and makes its photo ready. A second reading of the same event changes nothing.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;

  constructor(
    private readonly people: ErasePerson,
    private readonly uploads: UploadService,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('media', [
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case === 'deleted') await this.people.erase(event.value.userId);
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
  }
}
