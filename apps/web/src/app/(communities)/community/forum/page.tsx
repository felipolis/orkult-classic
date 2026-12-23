import { TOPICS_PER_PAGE } from '@orkult/contracts/community-rules';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { communityView, isMember } from '@/features/communities/community.ts';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { ContentDenied } from '@/features/communities/content-denied.tsx';
import { TopicTable } from '@/features/communities/forum/topic-table.tsx';
import { forumLink, newTopicLink } from '@/features/communities/links.ts';
import { ReportSelected } from '@/features/communities/report-spam.tsx';
import { SearchBox } from '@/features/communities/search-box.tsx';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { communities } from '@/server/communities.ts';

type ForumPageProps = { searchParams: Promise<{ cmm?: string; page?: string; note?: string }> };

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
      <CommunityNote note={params.note} />
      {outcome?.$case !== 'topics' ? (
        <ContentDenied denial={outcome?.value} />
      ) : (
        <>
          <SearchBox
            action="/community/search"
            communityId={community.id}
            label={(await getTranslations('SearchCommunity'))('look')}
          />
          <PageNav
            page={number}
            total={outcome.value.total}
            perPage={TOPICS_PER_PAGE}
            link={(to) => forumLink(community.id, to)}
          />
          {outcome.value.topics.length === 0 ? (
            <p className={styles.empty}>{t('none')}</p>
          ) : (
            <>
              <TopicTable topics={outcome.value.topics} selectable />
              <ReportSelected kind="topic" communityId={community.id} />
            </>
          )}
        </>
      )}
    </SectionPage>
  );
}
