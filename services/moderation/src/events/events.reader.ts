import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { AppsAnnouncement } from '@orkult/contracts/apps-events';
import { Report } from '@orkult/contracts/reports';
import { erasureReceipts, type Repetition, readEvents } from '@orkult/service-kit';
import { Audit } from '../audit/audit.js';
import { Intake } from '../cases/intake.js';
import { ErasePerson } from '../lifecycle/erase-person.js';

/**
 * Listens to the reports of every service, to Contas for who leaves, and to Apps for what the
 * staff decided of the apps, for the record.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('moderation');

  constructor(
    private readonly intake: Intake,
    private readonly people: ErasePerson,
    private readonly audit: Audit,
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
      {
        topic: 'apps',
        decode: AppsAnnouncement.decode,
        handle: async ({ announcement }: AppsAnnouncement, id, at) => {
          if (announcement?.$case !== 'reviewed') return;
          const { staffId, appId, approved, title, refusal } = announcement.value;
          await this.audit.fromEvent(id, at, {
            staffId,
            what: approved ? 'approved app' : 'refused app',
            note: [`${title} (${appId})`, refusal].filter(Boolean).join(': '),
          });
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }
}
