import { MAX_BOOKMARKS } from '@orkult/contracts/people-rules';
import { Frame, LinkButton, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { setOnList } from '@/features/crushes/actions.ts';
import { setBookmark, stopIgnoring } from '@/features/friends/actions.ts';
import { LISTS, type List, listsLink } from '@/features/people/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf, requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { friends } from '@/server/friends.ts';
import { profiles } from '@/server/profiles.ts';
import styles from './lists.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Lists');
  return { title: t('title') };
}

type ListsPageProps = { searchParams: Promise<{ list?: string; full?: string }> };

/**
 * "listas", one on each tab: paqueras, gatos e gatas, favoritos, and the people ignored. Only
 * their owner ever sees them.
 */
export default async function ListsPage({ searchParams }: ListsPageProps) {
  const { account, profile } = await requirePerson();
  const { list: asked, full } = await searchParams;
  const list = LISTS.find((each) => each === asked) ?? 'crushes';
  const t = await getTranslations('Lists');
  const cards = await cardsOf(await peopleOn(list, account.userId));
  const tabs = LISTS.map((key) => ({ key, label: t(`${key}.title`), href: listsLink(key) }));
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <Tabs tabs={tabs} current={list} label={t('title')} />
        {full !== undefined && (
          <p role="alert" className={styles.full}>
            {t('full', { most: MAX_BOOKMARKS })}
          </p>
        )}
        <p className={styles.intro}>{t(`${list}.explanation`)}</p>
        {cards.length === 0 ? (
          <p className={styles.empty}>{t(`${list}.none`)}</p>
        ) : (
          <ul className={styles.list}>
            {cards.map((card) => (
              <li key={card.userId}>
                <a href={profileLink(card.userId)}>
                  <PersonPhoto card={card} size="small" />
                </a>
                <a href={profileLink(card.userId)}>{fullName(card)}</a>
                <TakeOff list={list} uid={card.userId} />
              </li>
            ))}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}

async function peopleOn(list: List, userId: string): Promise<string[]> {
  switch (list) {
    case 'crushes':
      return (await profiles().getLists({ ownerId: userId })).crushIds;
    case 'hot':
      return (await profiles().getLists({ ownerId: userId })).hotIds;
    case 'bookmarks':
      return (await friends().listBookmarks({ userId })).userIds;
    case 'ignored':
      return (await friends().listIgnored({ userId })).userIds;
  }
}

const TAKE_OFF = {
  crushes: setOnList,
  hot: setOnList,
  bookmarks: setBookmark,
  ignored: stopIgnoring,
} satisfies Record<List, (form: FormData) => Promise<void>>;

async function TakeOff({ list, uid }: { list: List; uid: string }) {
  const t = await getTranslations('Lists');
  return (
    <form action={TAKE_OFF[list]}>
      <input type="hidden" name="uid" value={uid} />
      <input type="hidden" name="list" value={list} />
      <input type="hidden" name="on" value="no" />
      <input type="hidden" name="back" value="lists" />
      <LinkButton>{t(list === 'ignored' ? 'stopIgnoring' : 'remove')}</LinkButton>
    </form>
  );
}
