import { Injectable, Logger } from '@nestjs/common';
import { SCRAPS_IN_A_ROW, SCRAPS_IN_A_ROW_WAIT_S } from '@orkult/contracts/scrap-rules';
import { Redis } from '@orkult/service-kit';

/**
 * Scrap ARGV[3] from KEYS[1]'s author to its owner, unless there were already enough in a
 * row: then the seconds left to wait. The same scrap tried again was already counted. Each
 * scrap starts the wait again, and a scrap the other way, KEYS[2], is an answer: the row ends.
 */
const ONE_MORE = `
redis.call('DEL', KEYS[2])
if redis.call('SISMEMBER', KEYS[1], ARGV[3]) == 1 then return 0 end
if redis.call('SCARD', KEYS[1]) >= tonumber(ARGV[1]) then
  return math.max(redis.call('TTL', KEYS[1]), 1)
end
redis.call('SADD', KEYS[1], ARGV[3])
redis.call('EXPIRE', KEYS[1], ARGV[2])
return 0`;

/** Scraps written in a row to the same person, without an answer. */
@Injectable()
export class InARow {
  private readonly logger = new Logger(InARow.name);

  constructor(private readonly redis: Redis) {}

  /** Counts this scrap, once however many times it is tried, or says how long to wait. */
  async countOrWait(authorId: string, ownerId: string, scrapId: string): Promise<number> {
    try {
      const wait = await this.redis.client.eval(ONE_MORE, {
        keys: [keyOf(authorId, ownerId), keyOf(ownerId, authorId)],
        arguments: [String(SCRAPS_IN_A_ROW), String(SCRAPS_IN_A_ROW_WAIT_S), scrapId],
      });
      return Number(wait);
    } catch (error) {
      // Better to let scraps through than to stop them all: Envoy still limits each address.
      this.logger.error(`Redis did not answer, so scraps in a row are not counted: ${error}`);
      return 0;
    }
  }
}

function keyOf(authorId: string, ownerId: string): string {
  return `scraps:in-a-row:${authorId}:${ownerId}`;
}
