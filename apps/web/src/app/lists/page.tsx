import type { Card } from '@orkult/contracts/profiles';
import { Frame, LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { setOnList } from '../../crushes/actions.ts';
import { PageLayout } from '../../page/page-layout.tsx';
import { stopIgnoring } from '../../people/actions.ts';
import { fullName, profileLink } from '../../people/names.ts';
import { cardsOf, requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { PersonPhoto } from '../../people/person-photo.tsx';
import { friends } from '../../server/friends.ts';
import { profiles } from '../../server/profiles.ts';
import styles from './lists.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Lists');
  return { title: t('title') };
}

type Section = 'crushes' | 'hot' | 'ignored';

/** "listas": paqueras, gatos e gatas, and the people ignored. Only their owner ever sees them. */
export default async function ListsPage() {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Lists');
  const [{ crushIds, hotIds }, { userIds: ignoredIds }] = await Promise.all([
    profiles().getLists({ ownerId: account.userId }),
    friends().listIgnored({ userId: account.userId }),
  ]);
  const [crushes, hot, ignored] = await Promise.all([
    cardsOf(crushIds),
    cardsOf(hotIds),
    cardsOf(ignoredIds),
  ]);
  const sections: [Section, Card[]][] = [
    ['crushes', crushes],
    ['hot', hot],
    ['ignored', ignored],
  ];
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        {sections.map(([section, cards]) => (
          <section key={section} className={styles.section}>
            <h2 className={styles.heading}>
              {t(`${section}.title`)} <span className={styles.count}>({cards.length})</span>
            </h2>
            <p className={styles.intro}>{t(`${section}.explanation`)}</p>
            {cards.length === 0 ? (
              <p className={styles.empty}>{t(`${section}.none`)}</p>
            ) : (
              <ul className={styles.list}>
                {cards.map((card) => (
                  <li key={card.userId}>
                    <a href={profileLink(card.userId)}>
                      <PersonPhoto card={card} size="small" />
                    </a>
                    <a href={profileLink(card.userId)}>{fullName(card)}</a>
                    {section === 'ignored' ? (
                      <form action={stopIgnoring}>
                        <input type="hidden" name="uid" value={card.userId} />
                        <LinkButton>{t('stopIgnoring')}</LinkButton>
                      </form>
                    ) : (
                      <form action={setOnList}>
                        <input type="hidden" name="uid" value={card.userId} />
                        <input type="hidden" name="list" value={section} />
                        <input type="hidden" name="on" value="no" />
                        <input type="hidden" name="back" value="lists" />
                        <LinkButton>{t('remove')}</LinkButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </Frame>
    </PageLayout>
  );
}
