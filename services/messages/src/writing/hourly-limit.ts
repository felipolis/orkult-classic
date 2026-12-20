import { Injectable, Logger } from '@nestjs/common';
import { MESSAGES_PER_HOUR } from '@orkult/contracts/message-rules';
import { Redis } from '@orkult/service-kit';

const HOUR_MS = 60 * 60 * 1_000;

/**
 * Message ARGV[3] from KEYS[1]'s sender at ARGV[4], unless the last hour already had enough:
 * then the seconds until the oldest of them leaves the hour. The same message tried again was
 * already counted.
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

/** The messages each person sent in the last hour: a robot sends many more than a person. */
@Injectable()
export class HourlyLimit {
  private readonly logger = new Logger(HourlyLimit.name);

  constructor(private readonly redis: Redis) {}

  /** Counts this message, once however many times it is tried, or says how long to wait. */
  async countOrWait(senderId: string, messageId: string): Promise<number> {
    try {
      const wait = await this.redis.client.eval(ONE_MORE, {
        keys: [`messages:sent-last-hour:${senderId}`],
        arguments: [String(MESSAGES_PER_HOUR), String(HOUR_MS), messageId, String(Date.now())],
      });
      return Number(wait);
    } catch (error) {
      // Better to let messages through than to stop them all: Envoy still limits each address.
      this.logger.error(`Redis did not answer, so messages are not counted: ${error}`);
      return 0;
    }
  }
}
