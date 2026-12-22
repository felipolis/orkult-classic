import 'server-only';
import {
  Access,
  type Community,
  type GetCommunityResponse,
  Standing,
} from '@orkult/contracts/communities';
import { MEMBERS_MESSAGE_LIMIT } from '@orkult/contracts/community-rules';
import { cache } from 'react';
import { type Person, requirePerson } from '../people/person.ts';
import { communities } from '../server/communities.ts';
import { unlessInvalid } from '../server/connect.ts';

/** A community as the person signed in sees it: where they stand, and what waits for them. */
export type CommunityView = Omit<GetCommunityResponse, 'community'> & {
  person: Person;
  community: Community;
};

/**
 * The community an address names, seen by whoever is signed in; nothing when there is none, or
 * the id cannot be one. Asked once per page.
 */
export const communityView = cache(
  async (communityId: string | undefined): Promise<CommunityView | undefined> => {
    const person = await requirePerson();
    const answer = await unlessInvalid(
      communities().getCommunity({
        communityId: communityId ?? '',
        viewerId: person.account.userId,
      }),
      undefined,
    );
    if (!answer?.community) return undefined;
    return { ...answer, person, community: answer.community };
  },
);

/** The same for someone not signed in: only what the community says of itself. */
export const publicCommunity = cache(
  async (communityId: string | undefined): Promise<Community | undefined> => {
    const { community } = await unlessInvalid(
      communities().getCommunity({ communityId: communityId ?? '' }),
      { community: undefined },
    );
    return community;
  },
);

export function isMember(standing: Standing): boolean {
  return standing >= Standing.STANDING_MEMBER;
}

export function isModerator(standing: Standing): boolean {
  return standing >= Standing.STANDING_MODERATOR;
}

/**
 * Whether the person may write to every member, by the rule of 2008: the owner or a moderator, a
 * moderated community, the owner allowing it, fewer than 1,000 members. Mensagens checks it again.
 */
export function messagesMembers({ community, standing }: CommunityView): boolean {
  return (
    isModerator(standing) &&
    community.access === Access.ACCESS_MODERATED &&
    community.membersMessage &&
    community.memberCount < MEMBERS_MESSAGE_LIMIT
  );
}
