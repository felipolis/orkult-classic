import { Injectable } from '@nestjs/common';
import type { CommunitySearchable, TopicSearchable } from '@orkult/contracts/communities-events';
import { Pool } from 'pg';
import { listSearchableCommunities, listSearchableTopics } from './searchable.js';

/** Every community and topic, in pages, for the search to build its index again. */
@Injectable()
export class SearchableService {
  constructor(private readonly pool: Pool) {}

  communities(afterId: string | undefined, limit: number): Promise<CommunitySearchable[]> {
    return listSearchableCommunities(this.pool, afterId, limit);
  }

  topics(afterId: string | undefined, limit: number): Promise<TopicSearchable[]> {
    return listSearchableTopics(this.pool, afterId, limit);
  }
}
