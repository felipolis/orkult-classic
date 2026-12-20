import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { FriendsEvent } from '@orkult/contracts/friends-events';
import { type Repetition, readEvents } from '@orkult/service-kit';
import { ProfilesService } from '../general/profiles.service.js';
import { RatingsService } from '../ratings/ratings.service.js';
import { VisitsService } from '../visits/visits.service.js';

/**
 * Listens to Contas and Amigos: someone who leaves takes their profile along, and fans and karma
 * last as long as the friendship.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;

  constructor(
    private readonly profiles: ProfilesService,
    private readonly ratings: RatingsService,
    private readonly visits: VisitsService,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('profiles', [
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case !== 'deleted') return;
          await this.profiles.erase(event.value.userId);
          await this.visits.erase(event.value.userId);
        },
      },
      {
        topic: 'friends',
        decode: FriendsEvent.decode,
        handle: async ({ event }: FriendsEvent) => {
          if (event?.$case === 'removed') {
            await this.ratings.friendshipEnded(event.value.userId, event.value.friendId);
          } else if (event?.$case === 'created') {
            await this.ratings.friendshipMade(event.value.requesterId, event.value.accepterId);
          }
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
  }
}
