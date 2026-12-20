import { Injectable, Logger } from '@nestjs/common';
import { CHAT_LINES_PER_MINUTE } from '@orkult/contracts/chat-rules';
import { Redis } from '@orkult/service-kit';

const MINUTE_MS = 60 * 1_000;

/**
 * Line ARGV[3] from KEYS[1]'s author at ARGV[4], unless the last minute already had enough: then
 * the seconds until the oldest of them leaves the minute. The same line tried again was already
 * counted.
 */
const ONE_MORE = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', tonumber(ARGV[4]) - tonumber(ARGV[2]))
if redis.call('ZSCORE', KEYS[1], ARGV[3]) then return 0 end
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[1]) then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return math.max(math.ceil((tonumber(oldest[2]) + tonumber(ARGV[2]) - tonumber(ARGV[4])) / 1000), 1)
end
redis.call('ZADD', KEYS[1], ARGV[4], ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[2])
return 0`;

/** The lines each person sent in the last minute: a robot sends many more than a person types. */
@Injectable()
export class MinuteLimit {
  private readonly logger = new Logger(MinuteLimit.name);

  constructor(private readonly redis: Redis) {}

  /**
   * Counts this line, once however many times it is tried, or says how long to wait. The same
   * page id sent to another friend is another line.
   */
  async countOrWait(authorId: string, toId: string, clientId: string): Promise<number> {
    try {
      const wait = await this.redis.client.eval(ONE_MORE, {
        keys: [`chat:lines-last-minute:${authorId}`],
        arguments: [
          String(CHAT_LINES_PER_MINUTE),
          String(MINUTE_MS),
          `${toId}:${clientId}`,
          String(Date.now()),
        ],
      });
      return Number(wait);
    } catch (error) {
      // Better to let lines through than to stop every chat: Envoy still limits each address.
      this.logger.error(`Redis did not answer, so lines are not counted: ${error}`);
      return 0;
    }
  }
}
