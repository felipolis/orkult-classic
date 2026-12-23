import 'server-only';
import {
  Access,
  type Community,
  type GetCommunityResponse,
  Role,
  Standing,
} from '@orkult/contracts/communities';
import { MEMBERS_MESSAGE_LIMIT } from '@orkult/contracts/community-rules';
import { cache } from 'react';
import { type Person, requirePerson } from '@/features/people/person.ts';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';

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

/** What each standing counts for: who is in, who looks after it, who owns it. */
const RANKS: Partial<Record<Standing, number>> = {
  [Standing.STANDING_MEMBER]: 1,
  [Standing.STANDING_MODERATOR]: 2,
  [Standing.STANDING_CO_OWNER]: 3,
  [Standing.STANDING_OWNER]: 4,
};
const rankOf = (standing: Standing) => RANKS[standing] ?? 0;

export function isMember(standing: Standing): boolean {
  return rankOf(standing) >= 1;
}

export function isModerator(standing: Standing): boolean {
  return rankOf(standing) >= 2;
}

/** What each role is called, in the messages. */
export const ROLE_NAMES: Partial<Record<Role, 'member' | 'moderator' | 'coOwner' | 'owner'>> = {
  [Role.ROLE_MEMBER]: 'member',
  [Role.ROLE_MODERATOR]: 'moderator',
  [Role.ROLE_CO_OWNER]: 'coOwner',
  [Role.ROLE_OWNER]: 'owner',
};

/** The owner or a co-owner. */
export function isOwner(standing: Standing): boolean {
  return rankOf(standing) >= 3;
}

/** Whether the icon shows beside someone's name: only above them. Comunidades checks it again. */
export function manages({ community, standing, person }: CommunityView, userId: string): boolean {
  if (!userId || userId === person.account.userId || !isModerator(standing)) return false;
  const theirs =
    userId === community.ownerId
      ? Standing.STANDING_OWNER
      : community.coOwnerIds.includes(userId)
        ? Standing.STANDING_CO_OWNER
        : community.moderatorIds.includes(userId)
          ? Standing.STANDING_MODERATOR
          : Standing.STANDING_MEMBER;
  return rankOf(standing) > rankOf(theirs);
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
