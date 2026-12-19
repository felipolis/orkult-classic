import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService, Relation } from '@orkult/contracts/friends';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { ProfileEvent } from '@orkult/contracts/profiles-events';
import { runService } from '@orkult/service-kit';
import {
  freePort,
  startFakeService,
  startKafka,
  startPostgres,
  startSeaweedfs,
  watchOutbox,
} from '@orkult/test-kit';
import { ProfilesModule } from '../../src/profiles.module.js';

const DEADLINE_MS = 20_000;

/** The real service, with a Postgres, a Kafka and a SeaweedFS of its own, and Amigos played by the test. */
export async function startPerfil() {
  let relation = Relation.RELATION_NONE;
  const [postgres, kafka, photos, amigos] = await Promise.all([
    startPostgres(),
    startKafka('accounts'),
    startSeaweedfs('photos'),
    startFakeService<FriendsServer>(FriendsService, {
      getRelation: async () => ({
        relation,
        ownerIgnoresViewer: false,
        viewerIgnoresOwner: false,
        pending: 0,
      }),
    }),
  ]);
  const database = postgres.pool;
  const outbox = await watchOutbox(database);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    DATABASE_URL: postgres.url,
    KAFKA_BROKERS: kafka.address,
    S3_URL: photos.url,
    S3_ACCESS_KEY: photos.accessKey,
    S3_SECRET_KEY: photos.secretKey,
    FRIENDS_ADDRESS: amigos.address,
    GRPC_ADDRESS: address,
  });

  const service = await runService(ProfilesModule, [ProfilesService]);
  const profiles = connectTo<ProfilesServer>(ProfilesService, address, DEADLINE_MS);

  return {
    database,
    service,
    amigos,
    ...profiles.calls,

    /** What Amigos answers from now on, whoever asks. */
    relationIs(next: Relation) {
      relation = next;
    },

    /** Reads a photo as a visitor does: without keys. */
    photo(path: string) {
      return fetch(`${photos.url}${path}`);
    },

    async deleteAccount(userId: string): Promise<void> {
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    async announced() {
      return (await outbox())
        .filter(({ topic }) => topic === 'profiles')
        .map(({ payload }) => ProfileEvent.decode(payload).event);
    },

    async stop() {
      profiles.close();
      await service.close();
      await Promise.all([postgres.stop(), kafka.stop(), photos.stop(), amigos.stop()]);
    },
  };
}

export type Perfil = Awaited<ReturnType<typeof startPerfil>>;
