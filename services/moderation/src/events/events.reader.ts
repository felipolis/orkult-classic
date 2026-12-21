import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { Report } from '@orkult/contracts/reports';
import { erasureReceipts, type Repetition, readEvents } from '@orkult/service-kit';
import { Intake } from '../cases/intake.js';
import { ErasePerson } from '../lifecycle/erase-person.js';

/** Listens to the reports of every service, and to Contas for who leaves. */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('moderation');

  constructor(
    private readonly intake: Intake,
    private readonly people: ErasePerson,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('moderation', [
      {
        topic: 'reports',
        decode: Report.decode,
        handle: (report: Report, id, at) => this.intake.receive(report, id, at),
      },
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
