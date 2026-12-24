import { Injectable } from '@nestjs/common';
import type { Update } from '@orkult/contracts/notifications';
import { FriendsClient } from '../clients/friends.client.js';
import { MediaClient } from '../clients/media.client.js';
import { SettingsService } from '../settings/settings.service.js';
import { pageOf, READ_AT_ONCE } from './page-of.js';
import { type StoredUpdate, UpdateStore, uuidOfMoment } from './update-store.js';
import { UpdatesRepository } from './updates.repository.js';

/** Reads the boxes: what is left out is decided now, so it is always as things are. */
@Injectable()
export class UpdatesService {
  constructor(
    private readonly store: UpdateStore,
    private readonly repository: UpdatesRepository,
    private readonly settings: SettingsService,
    private readonly friends: FriendsClient,
    private readonly media: MediaClient,
  ) {}

  /**
   * Leaves out the updates of whoever is no longer a friend, or is not in the group chosen,
   * left Orkult or hides their updates, those removed or hidden since they were written, and
   * the photos of an album the viewer may no longer see.
   */
  async list(
    viewerId: string,
    since: number | undefined,
    after: string | undefined,
  ): Promise<{ updates: Update[]; next?: string }> {
    const { updatesGroupId } = await this.settings.updatesOf(viewerId);
    const from = since === undefined ? undefined : uuidOfMoment(new Date(since));
    return pageOf(
      after,
      (before) => this.store.boxOf(viewerId, { before, since: from, limit: READ_AT_ONCE }),
      (read) => this.shown(viewerId, read, updatesGroupId),
    );
  }

  /** What one friend did, left out by the same rules as in the box, but for the group chosen. */
  async ofFriend(viewerId: string, friendId: string, after: string | undefined) {
    return pageOf(
      after,
      (before) => this.store.ownOf(friendId, before, READ_AT_ONCE),
      (read) => this.shown(viewerId, read, undefined),
    );
  }

  private async shown(viewerId: string, read: StoredUpdate[], groupId: string | undefined) {
    if (read.length === 0) return [];
    const actorIds = [...new Set(read.map(({ actorId }) => actorId))];
    const [friends, hiding, { withdrawn, erased }] = await Promise.all([
      this.friends.among(viewerId, actorIds, groupId),
      this.settings.hidingOf(actorIds),
      this.repository.gone(read.flatMap(contentsOf), actorIds),
    ]);
    const kept = read.filter(
      (update) =>
        friends.has(update.actorId) &&
        !hiding.has(update.actorId) &&
        !erased.has(update.actorId) &&
        !contentsOf(update).some((content) => withdrawn.has(content)),
    );
    const unseen = await this.albumsUnseenBy(viewerId, kept);
    return kept.filter(({ what }) => what.$case !== 'photos' || !unseen.has(what.value.albumId));
  }

  /** An album's audience may have narrowed since its photos were delivered: Mídia says now. */
  private async albumsUnseenBy(viewerId: string, updates: StoredUpdate[]): Promise<Set<string>> {
    const albumIds = new Set(
      updates.flatMap(({ what }) => (what.$case === 'photos' ? [what.value.albumId] : [])),
    );
    const unseen = await Promise.all(
      [...albumIds].map(async (albumId) => {
        const { userIds } = await this.media.albumSeenBy(albumId, [viewerId]);
        return userIds.includes(viewerId) ? [] : [albumId];
      }),
    );
    return new Set(unseen.flat());
  }

  /** One's own updates, but those removed or hidden. */
  async mine(ownerId: string, after: string | undefined) {
    return pageOf(
      after,
      (before) => this.store.ownOf(ownerId, before, READ_AT_ONCE),
      async (read) => {
        const { withdrawn } = await this.repository.gone(read.flatMap(contentsOf), []);
        return read.filter((update) => !contentsOf(update).some((each) => withdrawn.has(each)));
      },
    );
  }

  /** Only one's own; hiding it twice is hiding it once. */
  async hide(ownerId: string, updateId: string): Promise<void> {
    if (!(await this.store.isOwn(ownerId, updateId))) return;
    await this.repository.withdraw(`update:${updateId}`);
    await this.store.forgetOwn(ownerId, updateId);
  }
}

/** An update is gone when it was hidden, or when what it is about was removed. */
function contentsOf({ updateId, content }: StoredUpdate): string[] {
  return [`update:${updateId}`, content];
}
