import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { ContentKind } from '@orkult/contracts/reports';
import { erasureReceipts, type Repetition, readEvents } from '@orkult/service-kit';
import { CommunitiesService } from '../communities/communities.service.js';
import { CommunityEventsService } from '../community-events/community-events.service.js';
import { ForumService } from '../forum/forum.service.js';
import { ErasePerson } from '../lifecycle/erase-person.js';
import { PollsService } from '../polls/polls.service.js';

/**
 * Listens to Contas, for who leaves, and to Moderação, for what the staff decide about a community
 * or what is in it. A second reading of the same event changes nothing.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;
  private readonly receipts = erasureReceipts('communities');

  constructor(
    private readonly people: ErasePerson,
    private readonly communities: CommunitiesService,
    private readonly forum: ForumService,
    private readonly polls: PollsService,
    private readonly communityEvents: CommunityEventsService,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('communities', [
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
          if (event?.$case === 'removed') {
            const { content } = event.value;
            if (content?.kind === ContentKind.CONTENT_KIND_COMMUNITY) {
              await this.communities.removeByStaff(content.id);
            } else if (content?.kind === ContentKind.CONTENT_KIND_TOPIC) {
              await this.forum.removeByStaff(content.id);
            } else if (content?.kind === ContentKind.CONTENT_KIND_POLL) {
              await this.polls.removeByStaff(content.id);
            } else if (content?.kind === ContentKind.CONTENT_KIND_COMMUNITY_EVENT) {
              await this.communityEvents.removeByStaff(content.id);
            }
          } else if (event?.$case === 'marked') {
            const { content, unsafe } = event.value;
            if (content?.kind === ContentKind.CONTENT_KIND_COMMUNITY) {
              await this.communities.mark(content.id, unsafe);
            }
          }
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
    await this.receipts.close();
  }
}
