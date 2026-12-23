import 'server-only';
import { FRIENDS_PER_PAGE } from '@orkult/contracts/people-rules';
import { cardsOf } from '@/features/people/person.ts';
import { friends } from '@/server/friends.ts';

/**
 * Whom an album can be kept for: every friend of the owner, in alphabetical order, and the
 * owner's groups. Asked page by page, as Amigos gives them.
 */
export async function choosableOf(ownerId: string) {
  const ids: string[] = [];
  for (let page = 1; ; page++) {
    const { userIds, total } = await friends().listFriends({ ownerId, viewerId: ownerId, page });
    ids.push(...userIds);
    if (userIds.length < FRIENDS_PER_PAGE || ids.length >= total) break;
  }
  const [cards, { groups }] = await Promise.all([cardsOf(ids), friends().listGroups({ ownerId })]);
  return { cards, groups };
}
