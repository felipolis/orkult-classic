import type { Card } from '@orkult/contracts/communities';
import { Tab } from '@orkult/contracts/search';
import { MAX_QUERY_LENGTH } from '@orkult/contracts/search-rules';
import { SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { addRelated } from '@/features/communities/actions.ts';
import { communityView, isOwner } from '@/features/communities/community.ts';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityPhoto } from '@/features/communities/community-photo.tsx';
import { communityLink } from '@/features/communities/links.ts';
import { SearchBox } from '@/features/communities/search-box.tsx';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { communities } from '@/server/communities.ts';
import { search } from '@/server/search.ts';

type RelatedPageProps = { searchParams: Promise<{ cmm?: string; q?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Related'))('addTitle') };
}

/** "adicionar" under the related communities (Help 13644, 2008): look for one, and choose it. */
export default async function RelatedPage({ searchParams }: RelatedPageProps) {
  const { cmm, q } = await searchParams;
  const view = await communityView(cmm);
  if (!view || !isOwner(view.standing)) notFound();
  const t = await getTranslations('Related');
  const format = await getFormatter();
  const { community, person } = view;
  const words = (typeof q === 'string' ? q : '').trim().slice(0, MAX_QUERY_LENGTH);
  const found = words
    ? await communitiesCalled(words, person.account.userId, person.account.safetyFilter)
    : [];
  const others = found?.filter(({ id }) => id !== community.id);

  return (
    <SectionPage view={view} title={t('addTitle')}>
      <SearchBox
        action="/community/related"
        communityId={community.id}
        words={words}
        label={t('look')}
      />
      {!others && <p className={styles.empty}>{t('down')}</p>}
      {words && others?.length === 0 && <p className={styles.empty}>{t('notFound')}</p>}
      {others && others.length > 0 && (
        <ul className={`${styles.list} ${styles.pictured}`}>
          {others.map((other) => (
            <li key={other.id}>
              <a href={communityLink(other.id)}>
                <CommunityPhoto community={other} size="small" />
              </a>
              <div className={styles.about}>
                <a href={communityLink(other.id)}>{other.name}</a>
                <span className={styles.role}>
                  {t('members', { count: format.number(other.memberCount) })}
                </span>
              </div>
              <form action={addRelated}>
                <input type="hidden" name="cmm" value={community.id} />
                <input type="hidden" name="related" value={other.id} />
                <SmallButton>{t('add')}</SmallButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </SectionPage>
  );
}

/** The first communities Busca finds, as they are now; nothing at all when it is down. */
async function communitiesCalled(
  words: string,
  viewerId: string,
  hideUnsafe: boolean,
): Promise<Card[] | undefined> {
  try {
    const { results } = await search().search({
      viewerId,
      query: words,
      tab: Tab.TAB_COMMUNITIES,
      page: 1,
      filters: {},
      hideUnsafe,
    });
    const communityIds = results.flatMap(({ result }) =>
      result?.$case === 'community' ? [result.value.communityId] : [],
    );
    if (communityIds.length === 0) return [];
    return (await communities().getCards({ communityIds })).cards;
  } catch (error) {
    console.error('Busca did not answer:', error);
    return undefined;
  }
}
