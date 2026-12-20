import { TOPICS_PER_PAGE } from '@orkult/contracts/community-rules';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { communityView, isMember } from '../../../communities/community.ts';
import { ContentDenied } from '../../../communities/content-denied.tsx';
import { forumLink, newTopicLink } from '../../../communities/links.ts';
import { PageNav, pageOf } from '../../../communities/page-nav.tsx';
import { TopicTable } from '../../../communities/topic-table.tsx';
import { communities } from '../../../server/communities.ts';
import styles from '../community-lists.module.css';
import { SectionPage } from '../section-page.tsx';

type ForumPageProps = { searchParams: Promise<{ cmm?: string; page?: string }> };

export async function generateMetadata({ searchParams }: ForumPageProps): Promise<Metadata> {
  const view = await communityView((await searchParams).cmm);
  const t = await getTranslations('Forum');
  return { title: view ? `${view.community.name} - ${t('title')}` : t('title') };
}

/** "fórum" (CommTopics of 2008): every topic, the one with the latest post first, 20 a page. */
export default async function ForumPage({ searchParams }: ForumPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view) notFound();
  const t = await getTranslations('Forum');
  const { community } = view;
  const number = pageOf(params.page);
  const { outcome } = await communities().listTopics({
    communityId: community.id,
    viewerId: view.person.account.userId,
    page: number,
    limit: TOPICS_PER_PAGE,
  });
  const create =
    outcome?.$case === 'topics' && isMember(view.standing)
      ? { href: newTopicLink(community.id), label: t('newTopic') }
      : undefined;

  return (
    <SectionPage view={view} title={t('title')} create={create}>
      {outcome?.$case !== 'topics' ? (
        <ContentDenied denial={outcome?.value} />
      ) : (
        <>
          <PageNav
            page={number}
            total={outcome.value.total}
            perPage={TOPICS_PER_PAGE}
            link={(to) => forumLink(community.id, to)}
          />
          {outcome.value.topics.length === 0 ? (
            <p className={styles.empty}>{t('none')}</p>
          ) : (
            <TopicTable topics={outcome.value.topics} />
          )}
        </>
      )}
    </SectionPage>
  );
}
