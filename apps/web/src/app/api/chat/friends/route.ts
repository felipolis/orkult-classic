import { CHOICE_NAMES, chatPeople, PRESENCE_NAMES } from '../../../../chat/route.ts';
import type { ChatFriend, FriendsAnswer } from '../../../../chat/shapes.ts';
import { chat } from '../../../../server/chat.ts';
import { siteRoute } from '../../../../server/site-route.ts';

/** The friends on line, and whoever wrote something not seen yet. */
export async function GET(request: Request): Promise<Response> {
  return siteRoute(request, async (userId): Promise<FriendsAnswer> => {
    const [{ choice, friends }, { withIds }] = await Promise.all([
      chat().listOnline({ userId }),
      chat().listUnread({ userId }),
    ]);
    const people = await chatPeople([...friends.map((friend) => friend.userId), ...withIds]);
    const online = friends.flatMap(({ userId: friendId, presence }): ChatFriend[] => {
      const person = people.get(friendId);
      return person ? [{ ...person, presence: PRESENCE_NAMES[presence] }] : [];
    });
    return {
      choice: CHOICE_NAMES[choice],
      online: online.sort((a, b) => a.name.localeCompare(b.name)),
      unread: withIds.flatMap((id) => people.get(id) ?? []),
    };
  });
}
