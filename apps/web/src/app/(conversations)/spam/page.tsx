import { Frame, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { type FolderPage, FolderView } from '@/features/messages/folder-view.tsx';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { SPAM_TABS, spamLink, spamTabNamed } from '@/features/spam/links.ts';
import { ReportedRequests, ReportedScraps } from '@/features/spam/reported.tsx';
import styles from './spam.module.css';

type SpamPageProps = {
  searchParams: Promise<{ tab?: string; reported?: string } & FolderPage>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Spam'))('title') };
}

/**
 * The folder "spam" (Help 93905, 2008): what "denunciar spam" took away, kept 30 days so a
 * mistake can be seen, then gone. It gathers scraps, messages and friend requests; the tabs are
 * inferred.
 */
export default async function SpamPage({ searchParams }: SpamPageProps) {
  const { account, profile } = await requirePerson();
  const params = await searchParams;
  const tab = spamTabNamed(params.tab);
  const t = await getTranslations('Spam');
  const tabs = SPAM_TABS.map((key) => ({
    key,
    label: t(`tabs.${key}`),
    href: spamLink(key),
  }));

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; {t('title')}
          </>
        }
      >
        <Tabs tabs={tabs} current={tab} label={t('folders')} />
        {params.reported !== undefined && (
          <p className={styles.notice} role="status">
            {t('reported')}
          </p>
        )}
        <p className={styles.about}>{t('about')}</p>
        {tab === 'messages' ? (
          <FolderView ownerId={account.userId} folder="spam" page={params} />
        ) : tab === 'requests' ? (
          <ReportedRequests userId={account.userId} />
        ) : (
          <ReportedScraps ownerId={account.userId} />
        )}
      </Frame>
    </PageLayout>
  );
}
