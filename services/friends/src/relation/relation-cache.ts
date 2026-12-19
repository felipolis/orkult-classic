import { Injectable, Logger } from '@nestjs/common';
import { Redis } from '@orkult/service-kit';

const KEPT_S = 15 * 60;

/**
 * Keeps answers about two people in Redis. Each person has a generation, a number that goes up
 * whenever their friendships, requests or ignores change. It is part of the key, so a change
 * makes the old answers unreachable at once; they expire by themselves.
 *
 * Any change that alters the relation of two people touches one of them: a friend in common
 * is a friendship of each. So the generations of the two are enough.
 */
@Injectable()
export class RelationCache {
  private readonly logger = new Logger(RelationCache.name);

  constructor(private readonly redis: Redis) {}

  /** The answer kept, or the one load gives, which is then kept. Without Redis, always load. */
  async get<Answer>(
    viewerId: string,
    ownerId: string,
    load: () => Promise<Answer>,
  ): Promise<Answer> {
    const key = await this.keyOf(viewerId, ownerId).catch(() => undefined);
    if (key) {
      const kept = await this.redis.client.get(key).catch(() => null);
      if (kept) return JSON.parse(kept) as Answer;
    }
    const answer = await load();
    if (key) {
      await this.redis.client.set(key, JSON.stringify(answer), { EX: KEPT_S }).catch(() => {});
    }
    return answer;
  }

  /** Call after the transaction is committed: what was kept about these people is old now. */
  async changed(...userIds: string[]): Promise<void> {
    try {
      await Promise.all(userIds.map((userId) => this.redis.client.incr(generation(userId))));
    } catch (error) {
      // The answers kept before expire in a quarter of an hour.
      this.logger.error(`Redis did not hear that ${userIds.join(', ')} changed: ${error}`);
    }
  }

  private async keyOf(viewerId: string, ownerId: string): Promise<string> {
    const [viewer, owner] = await this.redis.client.mGet([
      generation(viewerId),
      generation(ownerId),
    ]);
    return `relation:${viewerId}:${viewer ?? 0}:${ownerId}:${owner ?? 0}`;
  }
}

/** Never expires: Redis only evicts keys that do. */
function generation(userId: string): string {
  return `generation:${userId}`;
}
