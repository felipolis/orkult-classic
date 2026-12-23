import { ContentDenial } from '@orkult/contracts/communities';
import { type SearchResponse, Tab } from '@orkult/contracts/search';
import { LAST_PAGE, MAX_QUERY_LENGTH, RESULTS_PER_PAGE } from '@orkult/contracts/search-rules';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { communityView } from '@/features/communities/community.ts';
import styles from '@/features/communities/community-lists.module.css';
import { ContentDenied } from '@/features/communities/content-denied.tsx';
import { forumLink, searchCommunityLink } from '@/features/communities/links.ts';
import { SearchBox } from '@/features/communities/search-box.tsx';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { filterLabels } from '@/features/search/labels.ts';
import { ResultList } from '@/features/search/result-list.tsx';
import { search } from '@/server/search.ts';

type SearchCommunityPageProps = {
  searchParams: Promise<{ cmm?: string; q?: string; page?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('SearchCommunity'))('title') };
}

/** Searching one community (its Help title is of oct/2008): the topics of its forum [inferred]. */
export default async function SearchCommunityPage({ searchParams }: SearchCommunityPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view) notFound();
  const t = await getTranslations('SearchCommunity');
  const forum = await getTranslations('Forum');
  const { community, person } = view;
  const words = (typeof params.q === 'string' ? params.q : '').trim().slice(0, MAX_QUERY_LENGTH);
  const number = Math.min(pageOf(params.page), LAST_PAGE);
  let found: SearchResponse | undefined;
  let down = false;
  if (words && view.seesContent) {
    try {
      found = await search().search({
        viewerId: person.account.userId,
        query: words,
        tab: Tab.TAB_TOPICS,
        page: number,
        filters: {},
        hideUnsafe: person.account.safetyFilter,
        communityId: community.id,
      });
    } catch (error) {
      console.error('Busca did not answer:', error);
      down = true;
    }
  }

  return (
    <SectionPage
      view={view}
      title={t('title')}
      steps={
        <>
          <a href={forumLink(community.id)}>{forum('title')}</a> &gt; {t('title')}
        </>
      }
    >
      {view.seesContent ? (
        <SearchBox
          action="/community/search"
          communityId={community.id}
          words={words}
          label={t('look')}
        />
      ) : (
        <ContentDenied denial={ContentDenial.CONTENT_DENIAL_NOT_MEMBER} />
      )}
      {down && <p className={styles.empty}>{t('down')}</p>}
      {found?.results.length === 0 && <p className={styles.empty}>{t('none', { words })}</p>}
      {found && found.results.length > 0 && (
        <>
          <PageNav
            page={number}
            total={found.total}
            perPage={RESULTS_PER_PAGE}
            link={(to) => searchCommunityLink(community.id, words, to)}
          />
          <ResultList results={found.results} labels={await filterLabels()} />
        </>
      )}
    </SectionPage>
  );
}
