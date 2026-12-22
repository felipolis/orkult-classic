import type { Card } from '@orkult/contracts/profiles';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import styles from './friends-box.module.css';
import { profileLink } from './names.ts';
import { PersonPhoto } from './person-photo.tsx';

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
      <a href={own ? '/friends' : `/friends?uid=${ownerId}`}>{t('seeAll')}</a>
      {own && <a href="/friends/groups">{t('manage')}</a>}
      {own && <a href="/search?tab=people">{t('findMore')}</a>}
    </>
  );

  return (
    <Frame title={title} footer={total > 0 ? footer : undefined}>
      {cards.length === 0 ? (
        <p className={styles.empty}>{t(own ? 'noneMine' : 'noneTheirs')}</p>
      ) : (
        <ul className={styles.grid}>
          {cards.map((card) => (
            <li key={card.userId} className={styles.tile}>
              <a className={styles.thumb} href={profileLink(card.userId)}>
                <PersonPhoto card={card} size="small" />
              </a>
              <a href={profileLink(card.userId)}>{card.firstName}</a>
            </li>
          ))}
        </ul>
      )}
    </Frame>
  );
}
