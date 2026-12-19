import { Frame, LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../page/page-layout.tsx';
import { stopIgnoring } from '../../people/actions.ts';
import { fullName, profileLink } from '../../people/names.ts';
import { cardsOf, requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { PersonPhoto } from '../../people/person-photo.tsx';
import { friends } from '../../server/friends.ts';
import styles from './lists.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Lists');
  return { title: t('title') };
}

/** "listas": for now only the people ignored, who cannot ask to be friends. */
export default async function ListsPage() {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Lists');
  const { userIds } = await friends().listIgnored({ userId: account.userId });
  const cards = await cardsOf(userIds);
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <h2 className={styles.heading}>
          {t('ignored')} <span className={styles.count}>({cards.length})</span>
        </h2>
        <p className={styles.intro}>{t('explanation')}</p>
        {cards.length === 0 ? (
          <p className={styles.empty}>{t('none')}</p>
        ) : (
          <ul className={styles.list}>
            {cards.map((card) => (
              <li key={card.userId}>
                <a href={profileLink(card.userId)}>
                  <PersonPhoto card={card} size="small" />
                </a>
                <a href={profileLink(card.userId)}>{fullName(card)}</a>
                <form action={stopIgnoring}>
                  <input type="hidden" name="uid" value={card.userId} />
                  <LinkButton>{t('stopIgnoring')}</LinkButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}
