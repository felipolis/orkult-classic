import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from '../lifecycle/erase-person.js';

/** Listens to Contas, for who leaves. A second reading of the same event changes nothing. */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;

  constructor(private readonly people: ErasePerson) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('communities', [
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case === 'deleted') await this.people.erase(event.value.userId);
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
  }
}
