import 'server-only';
import { type Community, type GetCommunityResponse, Standing } from '@orkult/contracts/communities';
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

export function isMember(standing: Standing): boolean {
  return standing >= Standing.STANDING_MEMBER;
}

export function isModerator(standing: Standing): boolean {
  return standing >= Standing.STANDING_MODERATOR;
}
