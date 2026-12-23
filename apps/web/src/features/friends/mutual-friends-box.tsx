import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { friendsLink } from '@/features/people/links.ts';
import { cardsOf } from '@/features/people/person.ts';
import { friends } from '@/server/friends.ts';
import { CardGrid } from './card-grid.tsx';
import styles from './friends-box.module.css';

/**
 * "mutual friends" (Help, March 2008): under someone's friends, the ones they share with whoever
 * looks; no box when there are none.
 */
export async function MutualFriendsBox({
  viewerId,
  ownerId,
}: {
  viewerId: string;
  ownerId: string;
}) {
  const { userIds, total } = await friends().mutualFriends({ viewerId, ownerId });
  if (total === 0) return null;
  const t = await getTranslations('FriendsBox');
  return (
    <Frame
      title={
        <>
          {t('mutual')} <span className={styles.count}>({total})</span>
        </>
      }
      footer={<a href={friendsLink({ uid: ownerId, mutual: true })}>{t('seeAll')}</a>}
    >
      <CardGrid cards={await cardsOf(userIds)} />
    </Frame>
  );
}
