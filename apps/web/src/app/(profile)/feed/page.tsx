import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { PageLayout } from '@/components/page-layout.tsx';
import styles from '@/features/feeds/feeds.module.css';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { profiles } from '@/server/profiles.ts';

type FeedPageProps = { searchParams: Promise<{ uid?: string; id?: string }> };

/** Feed ids are numbers the database gives; anything else is a page that does not exist. */
const isFeedId = (id: string) => /^\d{1,19}$/.test(id);

/** The feed as this viewer may see it; asked once for the title and the page. */
const feedOf = cache((ownerId: string, viewerId: string, feedId: string) =>
  profiles().getFeedItems({ ownerId, viewerId, feedId }),
);

export async function generateMetadata({ searchParams }: FeedPageProps): Promise<Metadata> {
  const { uid, id } = await searchParams;
  const page = await pageOwner(uid);
  const { feed } =
    page && id && isFeedId(id)
      ? await feedOf(page.owner.card.userId, page.person.account.userId, id)
      : { feed: undefined };
  return { title: feed?.title ?? (await getTranslations('Feeds'))('feed') };
}

/**
 * One feed of a profile: its newest items, as read about once a day, and "ver site". The page of
 * 2008 is not known; it follows the other pages of a person.
 */
export default async function FeedPage({ searchParams }: FeedPageProps) {
  const { uid, id } = await searchParams;
  const page = await pageOwner(uid);
  if (!page || !id || !isFeedId(id)) notFound();
  const { person, owner, own } = page;
  const ownerId = owner.card.userId;
  const viewerId = person.account.userId;
  const [relation, { feed, items }] = await Promise.all([
    own ? undefined : relationBetween(viewerId, ownerId),
    feedOf(ownerId, viewerId, id),
  ]);
  if (!feed) notFound();
  const t = await getTranslations('Feeds');
  const format = await getFormatter();

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame
        title={feed.title}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt;{' '}
            <a href={profileLink(ownerId)}>{fullName(owner.card)}</a> &gt; {feed.title}
          </>
        }
      >
        {items.length === 0 ? (
          <p className={styles.empty}>{t('noItems')}</p>
        ) : (
          <ul className={styles.items}>
            {items.map((item) => (
              <li key={`${item.link}${item.title}`} className={styles.item}>
                {item.link ? (
                  <a href={item.link} rel="noopener noreferrer nofollow" target="_blank">
                    {item.title}
                  </a>
                ) : (
                  item.title
                )}
                {item.publishedAt && (
                  <span className={styles.date}>
                    {format.dateTime(item.publishedAt, { dateStyle: 'long', timeStyle: 'short' })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {feed.site && (
          <p className={styles.site}>
            <a href={feed.site} rel="noopener noreferrer nofollow" target="_blank">
              {t('viewSite')}
            </a>
          </p>
        )}
      </Frame>
    </PageLayout>
  );
}
