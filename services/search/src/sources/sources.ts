import { connectTo } from '@orkult/contracts/calls';
import { type CommunitiesServer, CommunitiesService } from '@orkult/contracts/communities';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import type { Kind } from '../indexes/kinds.js';
import { communityOf, personOf, topicOf, type Versioned } from '../indexing/documents.js';

const PAGE = 1_000;
/** A page of a thousand rows may take its time; the building waits for it. */
const DEADLINE_MS = 30_000;

/**
 * The services that own what the search holds, asked for all of it, in pages, when an index is
 * built again: the events of a week ago are gone from Kafka, the rows are not.
 */
export class Sources {
  private readonly profiles;
  private readonly communities;

  constructor(addresses: { profiles: string; communities: string }) {
    this.profiles = connectTo<ProfilesServer>(ProfilesService, addresses.profiles, DEADLINE_MS);
    this.communities = connectTo<CommunitiesServer>(
      CommunitiesService,
      addresses.communities,
      DEADLINE_MS,
    );
  }

  static fromSettings(): Sources {
    const settings = readSettings({
      PROFILES_ADDRESS: z.string().min(1),
      COMMUNITIES_ADDRESS: z.string().min(1),
    });
    return new Sources({
      profiles: settings.PROFILES_ADDRESS,
      communities: settings.COMMUNITIES_ADDRESS,
    });
  }

  /** Every document of the kind, a page at a time, in order of id. */
  async *pages(kind: Kind): AsyncGenerator<Versioned[]> {
    let after = '';
    for (;;) {
      const page = await this.page(kind, after);
      if (page.length) yield page;
      if (page.length < PAGE) return;
      after = page.at(-1)?.id ?? '';
    }
  }

  private async page(kind: Kind, after: string): Promise<Versioned[]> {
    switch (kind) {
      case 'people': {
        const { profiles } = await this.profiles.calls.listSearchable({
          afterUserId: after,
          limit: PAGE,
        });
        return profiles.map(personOf);
      }
      case 'communities': {
        const { communities } = await this.communities.calls.listSearchableCommunities({
          afterId: after,
          limit: PAGE,
        });
        return communities.map(communityOf);
      }
      case 'topics': {
        const { topics } = await this.communities.calls.listSearchableTopics({
          afterId: after,
          limit: PAGE,
        });
        return topics.map(topicOf);
      }
    }
  }

  close(): void {
    this.profiles.close();
    this.communities.close();
  }
}
