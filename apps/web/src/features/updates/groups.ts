import 'server-only';
import { getTranslations } from 'next-intl/server';
import { groupName } from '@/features/friends/group-name.ts';
import { friends } from '@/server/friends.ts';

/** One's groups of friends, named in the person's language, for the filter of updates. */
export async function groupChoicesOf(ownerId: string): Promise<{ id: string; name: string }[]> {
  const [t, { groups }] = await Promise.all([
    getTranslations('Groups'),
    friends().listGroups({ ownerId }),
  ]);
  return groups.map((group) => ({ id: group.groupId, name: groupName(t, group) }));
}
