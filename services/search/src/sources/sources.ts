import { type AppsServer, AppsService } from '@orkult/contracts/apps';
import { connectTo } from '@orkult/contracts/calls';
import { type CommunitiesServer, CommunitiesService } from '@orkult/contracts/communities';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import type { Kind } from '../indexes/kinds.js';
import { appOf, communityOf, personOf, topicOf, type Versioned } from '../indexing/documents.js';

const PAGE = 1_000;
/** A page of a thousand rows may take its time; the building waits for it. */
const DEADLINE_MS = 30_000;

/** Some documents, and where the next page starts; none after the last. */
type Page = { documents: Versioned[]; next?: string };

/**
 * The services that own what the search holds, asked for all of it, in pages, when an index is
 * built again: the events of a week ago are gone from Kafka, the rows are not.
 */
export class Sources {
  private readonly profiles;
  private readonly communities;
  private readonly apps;

  constructor(addresses: { profiles: string; communities: string; apps: string }) {
    this.profiles = connectTo<ProfilesServer>(ProfilesService, addresses.profiles, DEADLINE_MS);
    this.communities = connectTo<CommunitiesServer>(
      CommunitiesService,
      addresses.communities,
      DEADLINE_MS,
    );
    this.apps = connectTo<AppsServer>(AppsService, addresses.apps, DEADLINE_MS);
  }

  static fromSettings(): Sources {
    const settings = readSettings({
      PROFILES_ADDRESS: z.string().min(1),
      COMMUNITIES_ADDRESS: z.string().min(1),
      APPS_ADDRESS: z.string().min(1),
    });
    return new Sources({
      profiles: settings.PROFILES_ADDRESS,
      communities: settings.COMMUNITIES_ADDRESS,
      apps: settings.APPS_ADDRESS,
    });
  }

  /** Every document of the kind, a page at a time, in order of id. */
  async *pages(kind: Kind): AsyncGenerator<Versioned[]> {
    for (let after: string | undefined = ''; after !== undefined; ) {
      const { documents, next }: Page = await this.page(kind, after);
      if (documents.length) yield documents;
      after = next;
    }
  }

  private async page(kind: Kind, after: string): Promise<Page> {
    switch (kind) {
      case 'people': {
        const { profiles } = await this.profiles.calls.listSearchable({
          afterUserId: after,
          limit: PAGE,
        });
        return pageOf(profiles.map(personOf));
      }
      case 'communities': {
        const { communities } = await this.communities.calls.listSearchableCommunities({
          afterId: after,
          limit: PAGE,
        });
        return pageOf(communities.map(communityOf));
      }
      case 'topics': {
        const { topics } = await this.communities.calls.listSearchableTopics({
          afterId: after,
          limit: PAGE,
        });
        return pageOf(topics.map(topicOf));
      }
      case 'apps': {
        const { apps, next } = await this.apps.calls.listApprovedApps({ after });
        return { documents: apps.map(appOf), next: next || undefined };
      }
    }
  }

  close(): void {
    this.profiles.close();
    this.communities.close();
    this.apps.close();
  }
}

/** A page as long as asked for may have more after it; a shorter one is the last. */
function pageOf(documents: Versioned[]): Page {
  return { documents, next: documents.length === PAGE ? documents.at(-1)?.id : undefined };
}
