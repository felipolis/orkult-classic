import type { MemberPowers } from '@orkult/contracts/communities';
import type { RoleName } from '../communities/rows.js';

const RANK: Record<RoleName, number> = { member: 1, moderator: 2, 'co-owner': 3, owner: 4 };

/**
 * What someone may do about someone else in a community, from the role of each. Moderators remove
 * and ban (Help 48518, 2008), the owner does everything (Help 16608), and nobody does anything
 * about themselves, or about someone of the same role or above [inferred].
 */
export function powersOver(
  mine: RoleName | undefined,
  theirs: RoleName | undefined,
  same: boolean,
): MemberPowers {
  const rank = mine ? RANK[mine] : 0;
  const above = !same && rank > (theirs ? RANK[theirs] : 0);
  const moderates = above && rank >= RANK.moderator;
  const owns = above && rank >= RANK['co-owner'];
  return {
    handOver: owns && mine === 'owner' && theirs !== undefined,
    setModerator: owns && (theirs === 'member' || theirs === 'moderator'),
    setCoOwner: owns && mine === 'owner' && theirs !== undefined,
    remove: moderates && theirs !== undefined,
    ban: moderates,
    deletePosts: owns,
  };
}
