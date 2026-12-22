import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Redis } from './redis.module.js';

// Counting and setting the end of the count happen together: a count without an end would
// block someone forever.
const COUNT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count`;

export type Limit = {
  /** With the service in front, such as "accounts:passwords-from-one-place". */
  name: string;
  times: number;
  everySeconds: number;
  /** What happens while Redis does not answer: the limit is off, unless it says to refuse. */
  withoutRedis?: 'refuse';
};

/** Counts in Redis how many times something was tried, such as a password. */
@Injectable()
export class Limits {
  private readonly logger = new Logger(Limits.name);

  constructor(private readonly redis: Redis) {}

  /**
   * Counts one more time and says whether it is still within the limit. It counts before
   * the attempt, so many at once cannot all pass by seeing the same old number.
   */
  async allows(limit: Limit, ...who: string[]): Promise<boolean> {
    try {
      const count = await this.redis.client.eval(COUNT, {
        keys: [keyOf(limit, who)],
        arguments: [String(limit.everySeconds)],
      });
      return Number(count) <= limit.times;
    } catch (error) {
      const refused = limit.withoutRedis === 'refuse';
      this.logger.error(
        `Redis did not answer, so "${limit.name}" ${refused ? 'refuses all' : 'is off'}: ${error}`,
      );
      return !refused;
    }
  }

  async forget(limit: Limit, ...who: string[]): Promise<void> {
    await this.redis.client.del(keyOf(limit, who)).catch((error) => {
      this.logger.warn(`"${limit.name}" was not reset: ${error}`);
    });
  }
}

/** Nobody's e-mail or address is readable in Redis. */
function keyOf(limit: Limit, who: string[]): string {
  const hash = createHash('sha256').update(JSON.stringify(who)).digest('base64url');
  return `${limit.name}:${hash}`;
}
