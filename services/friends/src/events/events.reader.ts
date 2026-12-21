import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { ProfileEvent, type ProfileNamed } from '@orkult/contracts/profiles-events';
import { erasureReceipts, inTransaction, type Repetition, readEvents } from '@orkult/service-kit';
import { Pool } from 'pg';
import { GroupsService } from '../groups/groups.service.js';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { lockPeopleStillHere } from '../people/people.js';

/** Listens to Contas, for who leaves, and to Perfil, for who joins and their names. */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('friends');

  constructor(
    private readonly pool: Pool,
    private readonly groups: GroupsService,
    private readonly people: ErasePerson,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('friends', [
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
        topic: 'profiles',
        decode: ProfileEvent.decode,
        handle: async ({ event }: ProfileEvent) => {
          if (event?.$case === 'named') await this.named(event.value);
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }

  /** Keeps the name for alphabetical lists. Whoever has left is not brought back. */
  private async named({ userId, firstName, lastName, created }: ProfileNamed): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, userId))) return;
      await transaction.query('UPDATE people SET sort_name = $2 WHERE user_id = $1', [
        userId,
        `${firstName} ${lastName}`,
      ]);
      if (created) await this.groups.makeStarterGroups(transaction, userId);
    });
  }
}
