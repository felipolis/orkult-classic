import { Tabs } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { friendsLink, friendsMapLink } from '@/features/people/links.ts';

/** The tabs over one's own friends: the list, and "friends map" (Help, March 2008). */
export async function FriendsTabs({ current }: { current: 'list' | 'map' }) {
  const t = await getTranslations('FriendsMap');
  const tabs = [
    { key: 'list', label: t('friends'), href: friendsLink() },
    { key: 'map', label: t('title'), href: friendsMapLink },
  ];
  return <Tabs tabs={tabs} current={current} label={t('tabs')} />;
}
