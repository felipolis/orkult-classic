import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { FriendsEvent } from '@orkult/contracts/friends-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { ProfileEvent } from '@orkult/contracts/profiles-events';
import { type Content, Report } from '@orkult/contracts/reports';
import { runService } from '@orkult/service-kit';
import { freePort, startContainer, startKafka, startPostgres, watchOutbox } from '@orkult/test-kit';
import { expect, vi } from 'vitest';
import { FriendsModule } from '../../src/friends.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;
/** The first event waits for Kafka to hand the topics to the service. */
const READ_WITHIN_MS = 20_000;

/** The real service, with a Postgres, a Redis and a Kafka of its own. */
export async function startFriends() {
  const [postgres, redis, kafka] = await Promise.all([
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka('accounts', 'accounts.erasures', 'profiles', 'moderation'),
  ]);
  const database = postgres.pool;
  const outbox = await watchOutbox(database);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    DATABASE_URL: postgres.url,
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    KAFKA_BROKERS: kafka.address,
    GRPC_ADDRESS: address,
  });

  const service = await runService(FriendsModule, [FriendsService]);
  const friends = connectTo<FriendsServer>(FriendsService, address, DEADLINE_MS);
  let lastId = 1000;

  return {
    postgres,
    redis,
    database,
    service,
    ...friends.calls,

    /** Someone who has just made a profile, as Perfil announces it. */
    async newPerson(firstName = 'Pessoa', lastName = `${lastId + 1}`): Promise<string> {
      lastId += 1;
      const userId = String(lastId);
      await this.name(userId, firstName, lastName, true);
      return userId;
    },

    /** Sends the name as Perfil does and waits until it is read. */
    async name(
      userId: string,
      firstName: string,
      lastName: string,
      created = false,
      country = 'BR',
    ) {
      const named = { userId, firstName, lastName, country, created };
      await kafka.send(
        'profiles',
        ProfileEvent.encode({ event: { $case: 'named', value: named } }).finish(),
      );
      await vi.waitFor(async () => {
        const { rows } = await database.query(
          'SELECT sort_name, country FROM people WHERE user_id = $1',
          [userId],
        );
        expect(rows[0]).toEqual({ sort_name: `${firstName} ${lastName}`, country });
      }, READ_WITHIN_MS);
    },

    /** As Contas announces it. */
    async deleteAccount(userId: string): Promise<void> {
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    /** As Moderação announces that the staff removed a request. */
    async removedByStaff(content: Content): Promise<void> {
      await kafka.send(
        'moderation',
        ModerationEvent.encode({ event: { $case: 'removed', value: { content } } }).finish(),
      );
    },

    /** The reports sent to the staff since the last time. */
    async reports() {
      return (await outbox())
        .filter(({ topic }) => topic === 'reports')
        .map(({ key, payload }) => ({ key, report: Report.decode(payload) }));
    },

    /** What was announced since the last time. */
    async announced() {
      return (await this.announcedWithKeys()).map(({ event }) => event);
    },

    /** The same, with the key each event goes to Kafka with. */
    async announcedWithKeys() {
      return (await outbox())
        .filter(({ topic }) => topic === 'friends')
        .map(({ key, payload }) => ({ key, event: FriendsEvent.decode(payload).event }));
    },

    async stop() {
      friends.close();
      await service.close();
      await Promise.all([postgres.stop(), redis.stop(), kafka.stop()]);
    },
  };
}

export type TestFriends = Awaited<ReturnType<typeof startFriends>>;
