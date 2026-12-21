import 'server-only';
import { fullName } from '../people/names.ts';
import { cardsOf } from '../people/person.ts';
import { friends } from '../server/friends.ts';

/** As many as Amigos checks in one call. */
const CHECKED_AT_ONCE = 1_000;

/**
 * The friends one may invite, by name: every friend whom neither ignores, as Eventos will
 * check again when they are invited.
 */
export async function invitableOf(userId: string) {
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
