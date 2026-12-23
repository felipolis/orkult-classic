import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { ProfileEvent, type ProfileNamed } from '@orkult/contracts/profiles-events';
import { ContentKind } from '@orkult/contracts/reports';
import { erasureReceipts, inTransaction, type Repetition, readEvents } from '@orkult/service-kit';
import { Pool } from 'pg';
import { GroupsService } from '../groups/groups.service.js';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { lockPeopleStillHere } from '../people/people.js';
import { RelationCache } from '../relation/relation-cache.js';
import { ReportedRequestsService } from '../requests/reported-requests.service.js';

/**
 * Listens to Contas, for who leaves, to Perfil, for who joins and their names, and to Moderação,
 * for the requests the staff remove.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('friends');

  constructor(
    private readonly pool: Pool,
    private readonly groups: GroupsService,
    private readonly people: ErasePerson,
    private readonly cache: RelationCache,
    private readonly reported: ReportedRequestsService,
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
        topic: 'moderation',
        decode: ModerationEvent.decode,
        handle: async ({ event }: ModerationEvent) => {
          const content = event?.$case === 'removed' ? event.value.content : undefined;
          if (content?.kind === ContentKind.CONTENT_KIND_FRIEND_REQUEST) {
            await this.reported.removed(content);
          }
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

  /**
   * Keeps the name for alphabetical lists, and the country for who may ask whom to be friends.
   * Whoever has left is not brought back.
   */
  private async named(profile: ProfileNamed): Promise<void> {
    const { userId, firstName, lastName, country, created } = profile;
    await inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, userId))) return;
      await transaction.query('UPDATE people SET sort_name = $2, country = $3 WHERE user_id = $1', [
        userId,
        `${firstName} ${lastName}`,
        country || null,
      ]);
      if (created) await this.groups.makeStarterGroups(transaction, userId);
    });
    await this.cache.changed(userId);
  }
}
