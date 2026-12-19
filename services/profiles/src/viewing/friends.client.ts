import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService, Relation } from '@orkult/contracts/friends';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/** Asks the Friends service what one person is to another. */
@Injectable()
export class FriendsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(FriendsClient.name);
  private readonly friends = connectTo<FriendsServer>(
    FriendsService,
    readSettings({ FRIENDS_ADDRESS: z.string().min(1) }).FRIENDS_ADDRESS,
    DEADLINE_MS,
  );

  /** Without an answer, the viewer is treated as a stranger: they see less, never more. */
  async relation(viewerId: string, ownerId: string): Promise<Relation> {
    try {
      const { relation } = await this.friends.calls.getRelation({ viewerId, ownerId });
      return relation;
    } catch (error) {
      this.logger.warn(
        `Friends did not answer, so ${viewerId} sees ${ownerId} as a stranger: ${error}`,
      );
      return Relation.RELATION_NONE;
    }
  }

  onApplicationShutdown(): void {
    this.friends.close();
  }
}
