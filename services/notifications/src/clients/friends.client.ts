import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 2_000;

/** Asks Amigos who someone's friends are. Without an answer, the update or the page waits. */
@Injectable()
export class FriendsClient implements OnApplicationShutdown {
  private readonly friends = connectTo<FriendsServer>(
    FriendsService,
    readSettings({ FRIENDS_ADDRESS: z.string().min(1) }).FRIENDS_ADDRESS,
    DEADLINE_MS,
  );

  async allOf(userId: string): Promise<string[]> {
    const { userIds } = await this.friends.calls.allFriends({ userId });
    return userIds;
  }

  /**
   * Of these people, the owner's friends now; with a group, only the friends in it. A group
   * deleted since it was chosen is no filter: the page shows every friend, as its menu says.
   */
  async among(
    ownerId: string,
    userIds: string[],
    groupId: string | undefined,
  ): Promise<Set<string>> {
    const [{ friendIds }, inGroup, groupKept] = await Promise.all([
      this.friends.calls.friendsAmong({ ownerId, userIds, groupIds: [] }),
      groupId
        ? this.friends.calls.friendsAmong({ ownerId, userIds: [], groupIds: [groupId] })
        : undefined,
      groupId ? this.hasGroup(ownerId, groupId) : false,
    ]);
    const group = groupKept && inGroup && new Set(inGroup.friendIds);
    return new Set(group ? friendIds.filter((id) => group.has(id)) : friendIds);
  }

  async hasGroup(ownerId: string, groupId: string): Promise<boolean> {
    const { groups } = await this.friends.calls.listGroups({ ownerId });
    return groups.some((group) => group.groupId === groupId);
  }

  onApplicationShutdown(): void {
    this.friends.close();
  }
}
