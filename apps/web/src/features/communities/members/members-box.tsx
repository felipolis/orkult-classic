import { MEMBERS_BOX_SIZE } from '@orkult/contracts/community-rules';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
// The same grid as the friends box.
import styles from '@/features/friends/friends-box.module.css';
import { profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { communities } from '@/server/communities.ts';
import { membersLink } from '../links.ts';

/** "membros (1.873)": the newest nine on the right of the community's page [inferred]. */
export async function MembersBox({ communityId }: { communityId: string }) {
  const t = await getTranslations('MembersBox');
  const { members, total } = await communities().listMembers({ communityId, page: 1 });
  const cards = await cardsOf(members.slice(0, MEMBERS_BOX_SIZE).map(({ userId }) => userId));
  const title = (
    <>
      {t('title')} <span className={styles.count}>({total})</span>
    </>
  );

  return (
    <Frame title={title} footer={<a href={membersLink(communityId)}>{t('seeAll')}</a>}>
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
    </Frame>
  );
}
