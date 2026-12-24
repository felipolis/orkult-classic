import { Logger, Module, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { readIdentity } from '@orkult/identity';
import { createClient } from 'redis';
import { readSettings, storeUrl } from '../settings.js';

const COMMAND_TIMEOUT_MS = 500;
const LONGEST_RECONNECT_MS = 2_000;

/** The connection to Redis, under a name Nest can look for. */
export abstract class Redis {
  abstract readonly client: ReturnType<typeof connect>;
}

@Module({
  providers: [{ provide: Redis, useFactory: () => ({ client: connect() }) }],
  exports: [Redis],
})
export class RedisModule implements OnModuleInit, OnApplicationShutdown {
  constructor(private readonly redis: Redis) {}

  onModuleInit(): void {
    // Without waiting: a service keeps working, with fewer protections or a slower answer, while Redis is away.
    void this.redis.client.connect().catch(() => {});
  }

  onApplicationShutdown(): void {
    this.redis.client.destroy();
  }
}

function connect() {
  const { REDIS_URL } = readSettings({ REDIS_URL: storeUrl(/^rediss?$/) });
  const client = createClient({
    url: REDIS_URL,
    // Away from Redis, a command fails at once instead of waiting in line.
    disableOfflineQueue: true,
    commandOptions: { timeout: COMMAND_TIMEOUT_MS },
    // Redis too knows by the certificate that this is one of us.
    socket: {
      ...readIdentity(),
      reconnectStrategy: (tries) => Math.min(tries * 100, LONGEST_RECONNECT_MS),
    },
  });
  const logger = new Logger('Redis');
  client.on('error', (error: Error) => logger.warn(`Redis: ${error.message || error.name}`));
  return client;
}
