import { Injectable, Logger } from '@nestjs/common';
import {
  LIVE_KEEP_COUNT,
  LIVE_KEEP_SECONDS,
  type LiveNotice,
  liveChannel,
} from '@orkult/contracts/live';
import { Redis } from '../redis/redis.module.js';

/**
 * Keeps the notice in the person's stream and tells the pages open right now, in one step:
 * a page that connects in between finds it in the stream, and the id it carries lets the page
 * tell a notice it already got.
 */
const KEEP_AND_TELL = `
local id = redis.call('XADD', KEYS[1], 'MAXLEN', '~', ARGV[2], '*', 'notice', ARGV[1])
redis.call('EXPIRE', KEYS[1], ARGV[3])
redis.call('PUBLISH', KEYS[1], id .. ' ' .. ARGV[1])
return id`;

/** Notices sent at once, so a thousand of them do not wait for each other one by one. */
const AT_ONCE = 50;

/** What changed for someone, on its way to the pages they have open. */
@Injectable()
export class LiveNotices {
  private readonly logger = new Logger(LiveNotices.name);

  constructor(private readonly redis: Redis) {}

  /** A notice is a nicety: without Redis, the page shows the new number when it next opens. */
  async tell(userId: string, notice: LiveNotice): Promise<void> {
    try {
      await this.redis.client.eval(KEEP_AND_TELL, {
        keys: [liveChannel(userId)],
        arguments: [JSON.stringify(notice), String(LIVE_KEEP_COUNT), String(LIVE_KEEP_SECONDS)],
      });
    } catch (error) {
      this.logger.warn(`A live notice to ${userId} was lost: ${error}`);
    }
  }

  async tellAll(userIds: string[], notice: LiveNotice): Promise<void> {
    for (let from = 0; from < userIds.length; from += AT_ONCE) {
      await Promise.all(userIds.slice(from, from + AT_ONCE).map((id) => this.tell(id, notice)));
    }
  }
}
