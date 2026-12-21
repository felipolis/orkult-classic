import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { erasureReceipts, type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from './erase-person.js';

/** Listens to Contas, for who leaves. A second reading of the same event changes nothing. */
@Injectable()
export class AccountsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('events');

  constructor(private readonly people: ErasePerson) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('events', [
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case !== 'deleted') return;
          await this.people.erase(event.value.userId);
          await this.receipts.confirm(event.value.userId);
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }
}
