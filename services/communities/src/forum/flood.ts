import { Injectable, Logger } from '@nestjs/common';
import { POSTS_PER_MINUTE } from '@orkult/contracts/community-rules';
import { Redis } from '@orkult/service-kit';

const MINUTE_S = 60;

/** Counts one more in the minute that began with the first; true when it is past the limit. */
const ONE_MORE = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
return count > tonumber(ARGV[1]) and 1 or 0`;

/** What one person writes in a minute, in any community: topics, posts, polls and events. */
@Injectable()
export class Flood {
  private readonly logger = new Logger(Flood.name);

  constructor(private readonly redis: Redis) {}

  async tooFast(userId: string): Promise<boolean> {
    try {
      const over = await this.redis.client.eval(ONE_MORE, {
        keys: [`communities:writes:${userId}`],
        arguments: [String(POSTS_PER_MINUTE), String(MINUTE_S)],
      });
      return over === 1;
    } catch (error) {
      // Better to let posts through than to stop them all: Envoy still limits each address.
      this.logger.error(`Redis did not answer, so posts are not counted: ${error}`);
      return false;
    }
  }
}
