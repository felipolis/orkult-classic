import { Reach, Relation } from './generated/orkult/friends/v1/friends.js';

/**
 * Whether someone this far from the owner is inside the circle the owner chose in the privacy
 * tab. The owner and their friends are inside every circle.
 */
export function reaches(reach: Reach, relation: Relation): boolean {
  switch (relation) {
    case Relation.RELATION_SELF:
    case Relation.RELATION_FRIEND:
      return true;
    case Relation.RELATION_FRIEND_OF_FRIEND:
      return reach !== Reach.REACH_FRIENDS;
    default:
      return reach === Reach.REACH_EVERYONE;
  }
}
