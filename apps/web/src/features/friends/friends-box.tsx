import type { Card } from '@orkult/contracts/profiles';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { friendsLink } from '@/features/people/links.ts';
import { CardGrid } from './card-grid.tsx';
import styles from './friends-box.module.css';

type FriendsBoxProps = {
  ownerId: string;
  own: boolean;
  /** The newest nine, as Amigos gives them. */
  cards: Card[];
  total: number;
};

/** "meus amigos (46)": nine friends in a grid, as on the right of every page of a person. */
export async function FriendsBox({ ownerId, own, cards, total }: FriendsBoxProps) {
  const t = await getTranslations('FriendsBox');
  const title = (
    <>
      {t(own ? 'mine' : 'theirs')} <span className={styles.count}>({total})</span>
    </>
  );
  const footer = (
    <>
      <a href={friendsLink(own ? {} : { uid: ownerId })}>{t('seeAll')}</a>
      {own && <a href="/friends/groups">{t('manage')}</a>}
      {own && <a href="/search?tab=people">{t('findMore')}</a>}
    </>
  );

  return (
    <Frame title={title} footer={total > 0 ? footer : undefined}>
      {cards.length === 0 ? (
        <p className={styles.empty}>{t(own ? 'noneMine' : 'noneTheirs')}</p>
      ) : (
        <CardGrid cards={cards} />
      )}
    </Frame>
  );
}
