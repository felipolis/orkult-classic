import { Relation } from '@orkult/contracts/friends';
import { Audience } from '@orkult/contracts/profiles';
import type { AudienceName } from '../general/fields.js';

/** Which keys open a field for someone. Each relation sees what the ones further away see. */
const opens: Record<Relation, AudienceName[]> = {
  [Relation.RELATION_SELF]: ['only me', 'friends', 'friends of friends', 'everyone'],
  [Relation.RELATION_FRIEND]: ['friends', 'friends of friends', 'everyone'],
  [Relation.RELATION_FRIEND_OF_FRIEND]: ['friends of friends', 'everyone'],
  [Relation.RELATION_NONE]: ['everyone'],
  [Relation.RELATION_UNSPECIFIED]: ['everyone'],
  [Relation.UNRECOGNIZED]: ['everyone'],
};

export function canSee(relation: Relation, audience: AudienceName): boolean {
  return opens[relation].includes(audience);
}

/** "Who sees my profile like this?": the owner looks through the eyes of one audience. */
export const relationOfAudience: Partial<Record<Audience, Relation>> = {
  [Audience.AUDIENCE_ONLY_ME]: Relation.RELATION_SELF,
  [Audience.AUDIENCE_FRIENDS]: Relation.RELATION_FRIEND,
  [Audience.AUDIENCE_FRIENDS_OF_FRIENDS]: Relation.RELATION_FRIEND_OF_FRIEND,
  [Audience.AUDIENCE_EVERYONE]: Relation.RELATION_NONE,
};
