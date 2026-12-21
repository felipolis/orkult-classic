import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { ContentKind } from '@orkult/contracts/reports';
import { erasureReceipts, type Repetition, readEvents } from '@orkult/service-kit';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { StaffService } from '../staff/staff.service.js';

/**
 * Listens to Contas, for who leaves, and to Moderação, for an app the staff removed after a
 * report. A second reading of the same event changes nothing.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('apps');

  constructor(
    private readonly people: ErasePerson,
    private readonly staff: StaffService,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('apps', [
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
          if (event?.$case !== 'removed') return;
          const { content } = event.value;
          if (content?.kind === ContentKind.CONTENT_KIND_APP) await this.staff.takeDown(content.id);
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }
}
