import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { type Repetition, readEvents } from '@orkult/service-kit';
import { ProfilesService } from '../general/profiles.service.js';

/** Listens to what Contas announces: someone who leaves takes their profile along. */
@Injectable()
export class AccountsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;

  constructor(private readonly profiles: ProfilesService) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('profiles', [
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case !== 'deleted') return;
          await this.profiles.erase(event.value.userId);
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
  }
}
