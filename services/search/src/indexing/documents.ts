import type { AppListed } from '@orkult/contracts/apps-events';
import type { CommunitySearchable, TopicSearchable } from '@orkult/contracts/communities-events';
import type { ProfileSearchable } from '@orkult/contracts/profiles-events';
import { GONE_VERSION, type Kind } from '../indexes/kinds.js';

/** One document of an index, with the version its owner service gave it. */
export type Versioned = {
  kind: Kind;
  id: string;
  version: number;
  document: Record<string, unknown>;
};

export function personOf(profile: ProfileSearchable): Versioned {
  return {
    kind: 'people',
    id: profile.userId,
    version: profile.version,
    document: {
      name: `${profile.firstName} ${profile.lastName}`,
      gender: profile.gender,
      relationship: profile.relationship,
      birth_year: profile.birthYear,
      city: profile.city,
      state: profile.state,
      country: profile.country,
      languages: profile.languages,
      children: profile.children,
      sexual_orientation: profile.sexualOrientation,
      unsafe: profile.unsafe,
    },
  };
}

export function communityOf(community: CommunitySearchable): Versioned {
  return {
    kind: 'communities',
    id: community.communityId,
    version: community.version,
    document: {
      name: community.name,
      description: community.description,
      category: community.category,
      language: community.language,
      country: community.country,
      member_count: community.memberCount,
      unsafe: community.unsafe,
    },
  };
}

export function topicOf(topic: TopicSearchable): Versioned {
  return {
    kind: 'topics',
    id: topic.topicId,
    version: topic.version,
    document: {
      community_id: topic.communityId,
      title: topic.title,
      text: topic.text,
      post_count: topic.postCount,
      last_post_at: topic.lastPostAt,
      shown: topic.shown,
      unsafe: topic.unsafe,
    },
  };
}

export function appOf(app: AppListed): Versioned {
  return {
    kind: 'apps',
    id: app.appId,
    version: app.version,
    document: { title: app.title, author: app.author, description: app.description },
  };
}

/**
 * What stays of what went: a document with nothing but "gone", which no copy arriving late
 * replaces, as its version is above all others. Searches leave it out.
 */
export function goneOf(kind: Kind, id: string): Versioned {
  return { kind, id, version: GONE_VERSION, document: { gone: true } };
}
