import { randomUUID } from 'node:crypto';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { AccountEvent, PersonErased } from '@orkult/contracts/accounts-events';
import {
  type AppsServer,
  AppsService,
  type PendingApp,
  type ReviewAppRequest,
  ReviewOutcome,
} from '@orkult/contracts/apps';
import { type AppReviewed, AppsAnnouncement } from '@orkult/contracts/apps-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  ModerationEvent,
  type ModerationServer,
  ModerationService,
} from '@orkult/contracts/moderation';
import { ContentKind, Reason, Report } from '@orkult/contracts/reports';
import { type Member, Role, type StaffServer, StaffService } from '@orkult/contracts/staff';
import { runService } from '@orkult/service-kit';
import {
  freePort,
  startContainer,
  startFakeService,
  startKafka,
  startPostgres,
  watchOutbox,
} from '@orkult/test-kit';
import { expect, vi } from 'vitest';
import { Retention } from '../../src/lifecycle/retention.js';
import { ModerationModule } from '../../src/moderation.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;
const IN_ORDER = 'tests';

/**
 * The real service, with a Postgres, a Redis and a Kafka of its own. The test plays the others:
 * Equipe knows who is of the staff, Contas keeps what Moderação asked of each account, and Apps
 * the apps waiting and what the staff decided of each.
 */
export async function startModeration() {
  const staff = new Map<string, Member>();
  const asked: { call: 'suspend' | 'remove'; userId: string; until?: Date }[] = [];
  // Accounts Contas no longer has.
  const gone = new Set<string>();
  const waiting = new Map<string, PendingApp>();
  const reviewed: ReviewAppRequest[] = [];

  const [postgres, redis, kafka, fakeStaff, fakeAccounts, apps] = await Promise.all([
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka('reports', 'accounts', 'accounts.erasures', 'apps'),
    startFakeService<StaffServer>(StaffService, {
      getMember: async ({ memberId }) => ({ member: staff.get(memberId) }),
    }),
    startFakeService<AccountsServer>(AccountsService, {
      suspendAccount: async ({ userId, until }) => {
        asked.push({ call: 'suspend', userId, until });
        return { suspended: !gone.has(userId) };
      },
      removeAccount: async ({ userId }) => {
        asked.push({ call: 'remove', userId });
        return { removed: !gone.has(userId) };
      },
    }),
    startFakeService<AppsServer>(AppsService, {
      pendingApps: async () => ({ apps: [...waiting.values()] }),
      reviewApp: async (decision) => {
        const app = waiting.get(decision.appId);
        if (!app) return { outcome: ReviewOutcome.REVIEW_OUTCOME_ALREADY_DECIDED };
        if (app.sentAt !== decision.sentAt)
          return { outcome: ReviewOutcome.REVIEW_OUTCOME_CHANGED };
        waiting.delete(decision.appId);
        reviewed.push(decision);
        return { outcome: ReviewOutcome.REVIEW_OUTCOME_REVIEWED };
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
    STAFF_ADDRESS: fakeStaff.address,
    ACCOUNTS_ADDRESS: fakeAccounts.address,
    APPS_ADDRESS: apps.address,
  });

  const service = await runService(ModerationModule, [ModerationService]);
  const moderation = connectTo<ModerationServer>(ModerationService, address, DEADLINE_MS);
  const receipts = await kafka.watch('accounts.erasures');
  const erasedIds = new Set<string>();
  let lastId = 1000;

  return {
    database,
    ...moderation.calls,
    asked,
    gone,
    reviewed,

    /** An app sent by a developer, waiting for the staff. */
    newApp(title: string): string {
      const appId = randomUUID();
      waiting.set(appId, {
        card: {
          appId,
          title,
          author: 'Marble Jar',
          description: '',
          thumbnailUrl: '',
          screenshotUrl: '',
          rating: 0,
          ratings: 0,
          users: 0,
          developerId: '1',
          state: 1,
        },
        cardUrl: `https://apps.example.com/${appId}.xml`,
        canvasUrl: '',
        profileUrl: '',
        sentAt: Date.now(),
      });
      return appId;
    },

    newPerson(): string {
      lastId += 1;
      return String(lastId);
    },

    /** Someone Equipe knows. */
    newStaff(role = Role.ROLE_MODERATOR): string {
      const memberId = randomUUID();
      staff.set(memberId, { memberId, email: `${memberId}@example.com`, name: 'Lu', role });
      return memberId;
    },

    /** Equipe no longer lets them in. */
    removeStaff(memberId: string): void {
      staff.delete(memberId);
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

    /** Apps tells what the staff decided, as an event with this id. */
    async appReviewed(review: AppReviewed, id = randomUUID()) {
      await kafka.send(
        'apps',
        AppsAnnouncement.encode({ announcement: { $case: 'reviewed', value: review } }).finish(),
        id,
        review.appId,
      );
      return id;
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

    /** Waits until Moderação says it erased each of them. */
    async erased(...userIds: string[]): Promise<void> {
      await vi.waitFor(() => {
        for (const { value } of receipts()) erasedIds.add(PersonErased.decode(value).userId);
        for (const userId of userIds) expect(erasedIds).toContain(userId);
      }, 20_000);
    },

    async announced() {
      return (await outbox())
        .filter(({ topic }) => topic === 'moderation')
        .map(({ key, payload }) => ({ key, event: ModerationEvent.decode(payload).event }));
    },

    clean: (casesFor: string, auditFor: string) => service.get(Retention).clean(casesFor, auditFor),

    async stop() {
      moderation.close();
      await service.close();
      await Promise.all([
        postgres.stop(),
        redis.stop(),
        kafka.stop(),
        fakeAccounts.stop(),
        apps.stop(),
      ]);
    },
  };
}

export type TestModeration = Awaited<ReturnType<typeof startModeration>>;
