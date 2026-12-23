import { MAX_FEEDS } from '@orkult/contracts/people-rules';
import { Audience } from '@orkult/contracts/profiles';
import { Frame, LinkButton, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { removeFeed, setFeedsAudience } from '@/features/feeds/actions.ts';
import { AddFeedForm } from '@/features/feeds/add-feed-form.tsx';
import styles from '@/features/feeds/feeds.module.css';
import { feedLink } from '@/features/feeds/links.ts';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { getChoices } from '@/features/profile/fields/choices.ts';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Feeds'))('title') };
}

type FeedsPageProps = { searchParams: Promise<{ saved?: string }> };

/** "editar feeds": up to five sites, and who sees them. Only their owner comes here. */
export default async function FeedsPage({ searchParams }: FeedsPageProps) {
  const { saved } = await searchParams;
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Feeds');
  const { audiences } = await getChoices();
  const { feeds } = profile;
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <section className={styles.section}>
          <h2 className={styles.heading}>
            {t('mine')}{' '}
            <span className={styles.count}>
              ({feeds.length}/{MAX_FEEDS})
            </span>
          </h2>
          <p className={styles.intro}>{t('explanation', { most: MAX_FEEDS })}</p>
          {feeds.length === 0 ? (
            <p className={styles.empty}>{t('none')}</p>
          ) : (
            <ul className={styles.list}>
              {feeds.map((feed) => (
                <li key={feed.id}>
                  <a href={feedLink(account.userId, feed.id)}>{feed.title}</a>
                  {feed.site && <span className={styles.address}>{feed.site}</span>}
                  <form action={removeFeed}>
                    <input type="hidden" name="feed" value={feed.id} />
                    <LinkButton>{t('remove')}</LinkButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={styles.section}>
          <h2 className={styles.heading}>{t('addTitle')}</h2>
          <AddFeedForm full={feeds.length >= MAX_FEEDS} />
        </section>
        <section className={styles.section}>
          <h2 className={styles.heading}>{t('whoSees')}</h2>
          <form action={setFeedsAudience} className={styles.audience}>
            <label htmlFor="audience">{t('audience')}</label>
            <select
              id="audience"
              name="audience"
              defaultValue={profile.ownFeedsAudience ?? Audience.AUDIENCE_FRIENDS}
            >
              {audiences
                .filter(({ value }) => value !== Audience.AUDIENCE_ONLY_ME)
                .map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
            </select>
            <SmallButton>{t('save')}</SmallButton>
            {saved !== undefined && (
              <span className={styles.saved} role="status">
                {t('saved')}
              </span>
            )}
          </form>
        </section>
      </Frame>
    </PageLayout>
  );
}
