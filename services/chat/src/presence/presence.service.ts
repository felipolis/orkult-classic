import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Choice, type Friend, Presence } from '@orkult/contracts/chat';
import { AWAY_AFTER_SECONDS } from '@orkult/contracts/chat-rules';
import { LiveNotices, type Repetition, repeat } from '@orkult/service-kit';
import { FriendsClient } from '../clients/friends.client.js';
import { ChatListService } from '../list/chat-list.service.js';
import { ChatSettings, type ChoiceName } from '../list/chat-settings.js';
import { PresenceStore, type Shown } from './presence-store.js';

/** How often the pages closed without a word are looked for. */
const SWEEP_EVERY_MS = 15_000;

const PRESENCE_OF: Record<Shown, Presence> = {
  available: Presence.PRESENCE_AVAILABLE,
  away: Presence.PRESENCE_AWAY,
  busy: Presence.PRESENCE_BUSY,
  offline: Presence.PRESENCE_OFFLINE,
};
export const CHOICE_OF: Record<ChoiceName, Choice> = {
  available: Choice.CHOICE_AVAILABLE,
  busy: Choice.CHOICE_BUSY,
  offline: Choice.CHOICE_OFFLINE,
};

/**
 * Who is on line, as each friend may see it. A person is seen by the friends on their chat
 * list, or by all their friends if they chose so; never by someone either of them ignores.
 */
@Injectable()
export class PresenceService implements OnApplicationBootstrap, OnApplicationShutdown {
  private sweeping?: Repetition;

  constructor(
    private readonly store: PresenceStore,
    private readonly settings: ChatSettings,
    private readonly list: ChatListService,
    private readonly friends: FriendsClient,
    private readonly live: LiveNotices,
  ) {}

  onApplicationBootstrap(): void {
    this.sweeping = repeat('PresenceSweep', SWEEP_EVERY_MS, async () => {
      for (const userId of await this.store.sweep()) await this.tellWhoSees(userId);
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.sweeping?.stop();
  }

  /** A page of the person is open; the seconds since they last used it say if they are away. */
  async keepOnline(
    userId: string,
    idleSeconds: number,
  ): Promise<{ choice: Choice; presence: Presence }> {
    // Once a day, the first sign of the day ranks the list again.
    await this.list.keepFresh(userId);
    const { choice } = await this.settings.of(userId);
    const shown = shownFor(choice, idleSeconds);
    const before = await this.store.stillHere(userId, shown);
    if (before !== shown) await this.tellWhoSees(userId);
    return { choice: CHOICE_OF[choice], presence: PRESENCE_OF[shown] };
  }

  async choose(userId: string, choice: ChoiceName): Promise<void> {
    await this.settings.choose(userId, choice);
    // With no page open, the next one shows the choice.
    if (await this.store.isOnline(userId)) {
      const shown = shownFor(choice, 0);
      if ((await this.store.stillHere(userId, shown)) !== shown) await this.tellWhoSees(userId);
    }
    // The person's other pages show the new choice.
    await this.live.tell(userId, { changed: 'presence' });
  }

  /** The friends the viewer sees on line, and what each shows. */
  async online(viewerId: string): Promise<Friend[]> {
    return this.visibleAmong(viewerId, await this.friends.allFriends(viewerId));
  }

  /** Of these people, those the viewer sees on line. */
  async visibleAmong(viewerId: string, userIds: string[]): Promise<Friend[]> {
    const others = userIds.filter((id) => id !== viewerId);
    const shown = await this.store.shownBy(others);
    const onLine = others.filter((id) => shown.get(id) !== 'offline');
    if (onLine.length === 0) return [];
    const [partners, settings, listing] = await Promise.all([
      this.friends.partners(viewerId, onLine),
      this.settings.ofMany(onLine),
      this.list.listing(viewerId, onLine),
    ]);
    return onLine
      .filter(
        (id) =>
          partners.has(id) &&
          ((settings.get(id)?.audience ?? 'chat_list') === 'all_friends' || listing.has(id)),
      )
      .map((userId) => ({ userId, presence: PRESENCE_OF[shown.get(userId) ?? 'offline'] }));
  }

  /** The friends who may see the person and have a page open: their list is redrawn. */
  async tellWhoSees(userId: string): Promise<void> {
    const { audience } = await this.settings.of(userId);
    if (audience === 'all_friends') return this.tellAllFriends(userId);
    await this.tellOnline(await this.list.members(userId));
  }

  async tellAllFriends(userId: string): Promise<void> {
    if (await this.store.isSeen(userId)) {
      await this.tellOnline(await this.friends.allFriends(userId));
    }
  }

  /** Whether the two see each other changed: the pages of each one on line look again. */
  async tellEachOther(a: string, b: string): Promise<void> {
    await this.live.tellAll([...(await this.store.withPageOpen([a, b]))], {
      changed: 'presence',
    });
  }

  /** Whether these friends see the person may have changed, if the person shows on line. */
  async tellAbout(userId: string, friendIds: string[]): Promise<void> {
    if (await this.store.isSeen(userId)) await this.tellOnline(friendIds);
  }

  private async tellOnline(userIds: string[]): Promise<void> {
    // Someone who chose to appear off line still sees their friends.
    await this.live.tellAll([...(await this.store.withPageOpen(userIds))], {
      changed: 'presence',
    });
  }
}

/** Busy and off-line are chosen; away comes by itself after ten minutes without a touch. */
function shownFor(choice: ChoiceName, idleSeconds: number): Shown {
  if (choice !== 'available') return choice;
  return idleSeconds >= AWAY_AFTER_SECONDS ? 'away' : 'available';
}
