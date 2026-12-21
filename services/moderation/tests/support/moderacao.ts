import { randomUUID } from 'node:crypto';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { AccountEvent, PersonErased } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  ModerationEvent,
  type ModerationServer,
  ModerationService,
} from '@orkult/contracts/moderation';
import { ContentKind, Reason, Report } from '@orkult/contracts/reports';
import { runService } from '@orkult/service-kit';
import {
  freePort,
  startContainer,
  startFakeService,
  startKafka,
  startPostgres,
  watchOutbox,
} from '@orkult/test-kit';
import { Retention } from '../../src/lifecycle/retention.js';
import { ModerationModule } from '../../src/moderation.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;
const IN_ORDER = 'tests';

/**
 * The real service, with a Postgres, a Redis and a Kafka of its own. Contas is played by the
 * test: it knows who is of the staff and keeps what Moderação asked of each account.
 */
export async function startModeracao() {
  const staff = new Set<string>();
  const asked: { call: 'suspend' | 'remove'; userId: string; until?: Date }[] = [];
  // Accounts Contas no longer has.
  const gone = new Set<string>();

  const [postgres, redis, kafka, contas] = await Promise.all([
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka('reports', 'accounts', 'accounts.erasures'),
    startFakeService<AccountsServer>(AccountsService, {
      getAccount: async ({ userId }) => ({
        account: {
          userId,
          email: `${userId}@example.com`,
          language: 'pt-BR',
          staff: staff.has(userId),
          safetyFilter: true,
        },
      }),
      suspendAccount: async ({ userId, until }) => {
        asked.push({ call: 'suspend', userId, until });
        return { suspended: !gone.has(userId) };
      },
      removeAccount: async ({ userId }) => {
        asked.push({ call: 'remove', userId });
        return { removed: !gone.has(userId) };
      },
    }),
  ]);
  const database = postgres.pool;
  const outbox = await watchOutbox(database);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    DATABASE_URL: postgres.url,
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    KAFKA_BROKERS: kafka.address,
    GRPC_ADDRESS: address,
    ACCOUNTS_ADDRESS: contas.address,
  });

  const service = await runService(ModerationModule, [ModerationService]);
  const moderation = connectTo<ModerationServer>(ModerationService, address, DEADLINE_MS);
  const receipts = await kafka.watch('accounts.erasures');
  let lastId = 1000;

  return {
    database,
    ...moderation.calls,
    asked,
    gone,

    newPerson(): string {
      lastId += 1;
      return String(lastId);
    },

    /** Someone the "grant-staff" command made one of the staff. */
    newStaff(): string {
      lastId += 1;
      staff.add(String(lastId));
      return String(lastId);
    },

    /**
     * A report as the service that owns the content announces it. All go with one key, so they
     * are read in the order sent, and settle() knows when all were read.
     */
    async report(changes: Partial<Report> & { contentId?: string; authorId?: string }) {
      const { contentId, authorId, ...rest } = changes;
      const report: Report = {
        content: {
          kind: ContentKind.CONTENT_KIND_COMMUNITY,
          id: contentId ?? randomUUID(),
          authorId: authorId ?? '',
          placeId: '',
        },
        reporterId: '',
        reason: Reason.REASON_HATE,
        details: '',
        evidence: {
          title: 'Odeio segundas',
          text: 'Uma comunidade de ódio',
          image: Buffer.from([1, 2, 3]),
          lines: [],
        },
        genuineProfileId: '',
        ...rest,
      };
      const id = randomUUID();
      await kafka.send('reports', Report.encode(report).finish(), id, IN_ORDER);
      return report.content?.id ?? '';
    },

    /** Waits until Moderação has read every report sent so far, by one sent after them. */
    async settle() {
      const marker = randomUUID();
      const content = {
        kind: ContentKind.CONTENT_KIND_SCRAP,
        id: marker,
        authorId: '',
        placeId: '',
      };
      const report = {
        content,
        reporterId: '',
        reason: Reason.REASON_SPAM,
        details: '',
        evidence: undefined,
        genuineProfileId: '',
      };
      await kafka.send('reports', Report.encode(report).finish(), randomUUID(), IN_ORDER);
      const deadline = Date.now() + 20_000;
      for (;;) {
        const { rowCount } = await database.query('SELECT FROM cases WHERE content_id = $1', [
          marker,
        ]);
        if (rowCount) {
          await database.query('DELETE FROM cases WHERE content_id = $1', [marker]);
          return;
        }
        if (Date.now() > deadline) throw new Error('The reports were not read');
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    },

    async deleteAccount(userId: string): Promise<void> {
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    receipts: () => receipts().map(({ value }) => PersonErased.decode(value)),

    async announced() {
      return (await outbox())
        .filter(({ topic }) => topic === 'moderation')
        .map(({ key, payload }) => ({ key, event: ModerationEvent.decode(payload).event }));
    },

    clean: (casesFor: string, auditFor: string) => service.get(Retention).clean(casesFor, auditFor),

    async stop() {
      moderation.close();
      await service.close();
      await Promise.all([postgres.stop(), redis.stop(), kafka.stop(), contas.stop()]);
    },
  };
}

export type Moderacao = Awaited<ReturnType<typeof startModeracao>>;
