import { Injectable, Logger } from '@nestjs/common';
import { Redis } from './redis.module.js';

/** Counts one more in the time that began with the first; true when it is past the limit. */
const ONE_MORE = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
return count > tonumber(ARGV[1]) and 1 or 0`;

/** What is counted, for each person apart: how many times, in how long. */
export type FloodLimit = { name: string; times: number; everySeconds: number };

/** What one person does too fast: posts, comments, requests. */
@Injectable()
export class Flood {
  private readonly logger = new Logger(Flood.name);

  constructor(private readonly redis: Redis) {}

  /** Counts this one too, so many at once cannot all pass by seeing the same old number. */
  async tooFast({ name, times, everySeconds }: FloodLimit, userId: string): Promise<boolean> {
    try {
      const over = await this.redis.client.eval(ONE_MORE, {
        keys: [`${name}:${userId}`],
        arguments: [String(times), String(everySeconds)],
      });
      return over === 1;
    } catch (error) {
      // Better to let them through than to stop everyone: Envoy still limits each address.
      this.logger.error(`Redis did not answer, so "${name}" is not counted: ${error}`);
      return false;
    }
  }
}
