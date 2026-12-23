import { randomUUIDv7 } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { Injectable, Logger } from '@nestjs/common';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { holdCommunity, owns } from '../communities/place.js';
import { powersOver } from '../roles/powers.js';
import { roleOf } from '../roles/roles.service.js';
import { ForumService } from './forum.service.js';
import { type FoundPost, PostStore, writtenAt } from './post-store.js';

/** Whoever asked waits this long for it to end, so the page they see next is usually clean. */
const WAITED_MS = 2_000;

type Sweep = { id: string; communityId: string; authorId: string | null; before: Date };

/**
 * "excluir todas as mensagens deste usuário" and "excluir mensagens anônimas" (Help 16606 and
 * 11719, 2008). A topic stays with what the others posted in it, and goes once it has no posts.
 *
 * Each sweep is written down first and begins at once; a long one goes on after the answer. The
 * cleanup does it again until every post that was on its way to Cassandra at that moment has had
 * the time to get there.
 */
@Injectable()
export class Sweeps {
  private readonly logger = new Logger(Sweeps.name);
  /** The sweeps this copy of the service is doing: asked again meanwhile, each is done once. */
  private readonly running = new Set<string>();

  constructor(
    private readonly pool: Pool,
    private readonly posts: PostStore,
    private readonly forum: ForumService,
  ) {}

  async postsBy(communityId: string, viewerId: string, authorId: string): Promise<boolean> {
    return this.start(communityId, viewerId, authorId);
  }

  async anonymousPosts(communityId: string, ownerId: string): Promise<boolean> {
    return this.start(communityId, ownerId, null);
  }

  /** Every sweep still written down; those older than "settled" are crossed out once done. */
  async runAll(settled: string, stopping?: AbortSignal): Promise<void> {
    const { rows } = await this.pool.query<Sweep & { last: boolean }>(
      `SELECT id::text, community_id::text AS "communityId", author_id::text AS "authorId", before,
              before < now() - $1::interval AS last
       FROM sweeps ORDER BY before`,
      [settled],
    );
    for (const { last, ...sweep } of rows) {
      if (stopping?.aborted) return;
      const done = await this.tryToRun(sweep);
      // Asked again meanwhile, it stays for the posts written since.
      if (done && last) {
        await this.pool.query('DELETE FROM sweeps WHERE id = $1 AND before = $2', [
          sweep.id,
          sweep.before,
        ]);
      }
    }
  }

  private async start(
    communityId: string,
    viewerId: string,
    authorId: string | null,
  ): Promise<boolean> {
    const before = new Date();
    const id = await inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      const role = await roleOf(transaction, communityId, viewerId);
      const allowed =
        authorId === null
          ? owns({ role })
          : powersOver(
              role,
              await roleOf(transaction, communityId, authorId),
              viewerId === authorId,
            ).deletePosts;
      if (!allowed) return undefined;
      // The same one asked again takes in what was written since, and is still a single one.
      const { rows } = await transaction.query<{ id: string }>(
        `UPDATE sweeps SET before = $3
         WHERE community_id = $1 AND author_id IS NOT DISTINCT FROM $2 RETURNING id::text`,
        [communityId, authorId, before],
      );
      if (rows[0]) return rows[0].id;
      const made = randomUUIDv7();
      await transaction.query(
        'INSERT INTO sweeps (id, community_id, author_id, before) VALUES ($1, $2, $3, $4)',
        [made, communityId, authorId, before],
      );
      return made;
    });
    if (!id) return false;
    const waited = new AbortController();
    await Promise.race([
      this.tryToRun({ id, communityId, authorId, before }),
      setTimeout(WAITED_MS, undefined, { signal: waited.signal }).catch(() => undefined),
    ]);
    waited.abort();
    return true;
  }

  /** Whether it was done; what fails, or is being done already, waits for the next cleanup. */
  private async tryToRun(sweep: Sweep): Promise<boolean> {
    if (this.running.has(sweep.id)) return false;
    this.running.add(sweep.id);
    try {
      await this.run(sweep);
      return true;
    } catch (error) {
      this.logger.warn(`A sweep waits for the cleanup: ${error}`);
      return false;
    } finally {
      this.running.delete(sweep.id);
    }
  }

  private async run(sweep: Sweep): Promise<void> {
    if (sweep.authorId !== null) {
      for await (const batch of this.posts.by(sweep.authorId)) {
        // Those posted without a name stay: gone with the others, they would tell whose they were.
        const named = batch.filter(({ anonymous }) => !anonymous);
        await this.take(sweep, await this.inCommunity(sweep.communityId, named));
      }
      return;
    }
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT id::text FROM topics WHERE community_id = $1 AND has_anonymous',
      [sweep.communityId],
    );
    for (const { id } of rows) {
      for await (const batch of this.posts.of(id)) {
        await this.take(
          sweep,
          batch.filter(({ anonymous }) => anonymous),
        );
      }
    }
  }

  private async take({ before }: Sweep, posts: FoundPost[]): Promise<void> {
    await this.forum.takeAway(posts.filter(({ postId }) => writtenAt(postId) <= before.getTime()));
  }

  private async inCommunity(communityId: string, posts: FoundPost[]): Promise<FoundPost[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT id::text FROM topics WHERE community_id = $1 AND id = ANY($2::uuid[])',
      [communityId, [...new Set(posts.map(({ topicId }) => topicId))]],
    );
    const here = new Set(rows.map(({ id }) => id));
    return posts.filter(({ topicId }) => here.has(topicId));
  }
}
