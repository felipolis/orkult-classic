import { Injectable, Logger } from '@nestjs/common';
import { ONLINE_FOR_SECONDS } from '@orkult/contracts/chat-rules';
import { Redis } from '@orkult/service-kit';

/** Who has a page open, and until when that holds without a new sign. */
const ONLINE = 'chat:online';
const shownKey = (userId: string) => `chat:shown:${userId}`;

/** The shown presence outlives the deadline a while, so the sweep still reads what it was. */
const SHOWN_OUTLIVES_MS = 60_000;

/** How the presence is written in Redis. */
export type Shown = 'available' | 'away' | 'busy' | 'offline';

/**
 * The person's page is open, showing ARGV[2] to friends until ARGV[3]. Returns what it showed
 * before, so only a change is told; a page whose time passed showed nothing.
 */
const STILL_HERE = `
local deadline = redis.call('ZSCORE', KEYS[1], ARGV[1])
local before = redis.call('GET', KEYS[2])
if not deadline or tonumber(deadline) <= tonumber(ARGV[4]) then before = false end
redis.call('SET', KEYS[2], ARGV[2], 'PXAT', tonumber(ARGV[3]) + tonumber(ARGV[5]))
redis.call('ZADD', KEYS[1], ARGV[3], ARGV[1])
return before or 'offline'`;

/**
 * Gone when its time passed: only the request that takes it away gets what it showed, and
 * so tells the friends. Any other gets ''.
 */
const GONE_IF_LATE = `
local deadline = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not deadline or tonumber(deadline) > tonumber(ARGV[2]) then return '' end
local shown = redis.call('GET', KEYS[2])
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('DEL', KEYS[2])
return shown or 'offline'`;

/** Who is on line and what each shows, kept in Redis, where it lasts only as long as a page asks. */
@Injectable()
export class PresenceStore {
  private readonly logger = new Logger(PresenceStore.name);

  constructor(private readonly redis: Redis) {}

  /** What the person showed before. */
  async stillHere(userId: string, shown: Shown): Promise<Shown> {
    const now = Date.now();
    const until = now + ONLINE_FOR_SECONDS * 1_000;
    const before = await this.redis.client.eval(STILL_HERE, {
      keys: [ONLINE, shownKey(userId)],
      arguments: [userId, shown, String(until), String(now), String(SHOWN_OUTLIVES_MS)],
    });
    return before as Shown;
  }

  async isOnline(userId: string): Promise<boolean> {
    return (await this.withPageOpen([userId])).size > 0;
  }

  /** A page of the person is open, and they do not hide as off-line. */
  async isSeen(userId: string): Promise<boolean> {
    return (await this.shownBy([userId])).get(userId) !== 'offline';
  }

  /** Those of these people with a page open, whatever they show. */
  async withPageOpen(userIds: string[]): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    try {
      const scores = await this.redis.client.zmScore(ONLINE, userIds);
      return new Set(userIds.filter((_, at) => scores[at] !== null));
    } catch (error) {
      this.logger.warn(`Redis did not answer, so nobody has a page open: ${error}`);
      return new Set();
    }
  }

  /** What each of these people shows; those without a page open show "offline". */
  async shownBy(userIds: string[]): Promise<Map<string, Shown>> {
    if (userIds.length === 0) return new Map();
    try {
      const now = Date.now();
      const [values, deadlines] = await Promise.all([
        this.redis.client.mGet(userIds.map(shownKey)),
        this.redis.client.zmScore(ONLINE, userIds),
      ]);
      return new Map(
        userIds.map((id, at) => {
          const open = (deadlines[at] ?? 0) > now;
          return [id, open ? ((values[at] as Shown | null) ?? 'offline') : 'offline'];
        }),
      );
    } catch (error) {
      // Without Redis nobody seems on line, but the chat itself still works.
      this.logger.warn(`Redis did not answer, so nobody is on line: ${error}`);
      return new Map(userIds.map((id) => [id, 'offline']));
    }
  }

  /**
   * Those whose time passed and who showed themselves: the ones this call took away, each told
   * by one call only. Someone hidden as off-line leaves without a word.
   */
  async sweep(): Promise<string[]> {
    // Until Redis is reached there is nothing to sweep, nor anyone to tell.
    if (!this.redis.client.isReady) return [];
    const now = Date.now();
    const late = await this.redis.client.zRangeByScore(ONLINE, '-inf', now, {
      LIMIT: { offset: 0, count: 500 },
    });
    const gone: string[] = [];
    for (const userId of late) {
      const shown = await this.redis.client.eval(GONE_IF_LATE, {
        keys: [ONLINE, shownKey(userId)],
        arguments: [userId, String(now)],
      });
      if (shown !== '' && shown !== 'offline') gone.push(userId);
    }
    return gone;
  }

  async forget(userId: string): Promise<void> {
    await Promise.all([
      this.redis.client.zRem(ONLINE, userId),
      this.redis.client.del(shownKey(userId)),
    ]);
  }
}
