import 'server-only';
import { friends } from '../server/friends.ts';
import { fullName } from './names.ts';
import { cardsOf } from './person.ts';

/** As many as Amigos checks in one call. */
const CHECKED_AT_ONCE = 1_000;

/**
 * The friends one may invite to an event or ask something, by name: every friend whom neither
 * ignores, as the services check again when the form is sent.
 */
export async function closeFriendsOf(userId: string) {
  const { userIds } = await friends().allFriends({ userId });
  const checks = [];
  for (let start = 0; start < userIds.length; start += CHECKED_AT_ONCE) {
    const among = userIds.slice(start, start + CHECKED_AT_ONCE);
    checks.push(friends().closeFriends({ userId, among }));
  }
  const close = (await Promise.all(checks)).flatMap((answer) => answer.userIds);
  return (await cardsOf(close))
    .map((card) => ({ id: card.userId, name: fullName(card) }))
    .sort((one, other) => one.name.localeCompare(other.name));
}
