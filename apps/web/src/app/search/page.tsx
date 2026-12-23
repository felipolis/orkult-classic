import type { SearchResponse } from '@orkult/contracts/search';
import { LAST_PAGE, MAX_QUERY_LENGTH, RESULTS_PER_PAGE } from '@orkult/contracts/search-rules';
import { Frame, SmallButton, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { FilterColumn } from '@/features/search/filter-column.tsx';
import { filterLabels } from '@/features/search/labels.ts';
import { changed, keptFields, queryOf, type SearchQuery, TABS } from '@/features/search/query.ts';
import { RefineForm } from '@/features/search/refine-form.tsx';
import { ResultList } from '@/features/search/result-list.tsx';
import { ResultsPager } from '@/features/search/results-pager.tsx';
import { settingsLink } from '@/features/settings/links.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { search } from '@/server/search.ts';
import styles from './search.module.css';

type SearchPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const t = await getTranslations('Search');
  const { words } = queryOf(await searchParams);
  return { title: words ? t('title', { words }) : t('searchPage') };
}

/** What Busca answered: the results, nothing (a filter no list has), or that it is down. */
type Answer = SearchResponse | 'refused' | 'down';

/**
 * The results of "pesquisa do orkut" (nov/2008): tabs, "pesquisar novamente", the results in
 * twelves up to the thousandth, and the filters at the right. Busca down, only this box says so.
 */
export default async function SearchPage({ searchParams }: SearchPageProps) {
  const query = queryOf(await searchParams);
  const person = await requirePerson();
  const t = await getTranslations('Search');
  const [answer, labels] = await Promise.all([
    query.words ? answerOf(person.account.userId, query, person.account.safetyFilter) : undefined,
    filterLabels(),
  ]);
  const found = typeof answer === 'object' ? answer : undefined;

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={person.profile} />}
      end={
        found && (
          <FilterColumn
            query={query}
            countries={found.countries}
            languages={found.languages}
            labels={labels}
          />
        )
      }
    >
      <Frame
        title={query.words ? t('title', { words: query.words }) : t('searchPage')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; {t('searchPage')}
          </>
        }
      >
        {query.words && (
          <Tabs
            label={t('tabsLabel')}
            current={query.tab}
            tabs={(Object.keys(TABS) as (keyof typeof TABS)[]).map((tab) => ({
              key: tab,
              label: t(`tabs.${tab}`),
              href: changed(query, { tab }),
            }))}
          />
        )}
        <SearchAgain query={query} filtered={person.account.safetyFilter} />
        {answer === 'down' && <p className={styles.down}>{t('down')}</p>}
        {found && (
          <>
            <RefineForm
              query={query}
              labels={labels}
              heading={t.rich('resultsFor', { words: query.words, b: (chunks) => <b>{chunks}</b> })}
            />
            {found.suggestion && (
              <p className={styles.suggestion}>
                {t.rich('didYouMean', {
                  words: found.suggestion,
                  link: (chunks) => (
                    <a href={changed({ ...query, words: found.suggestion ?? '' }, {})}>{chunks}</a>
                  ),
                })}
              </p>
            )}
            {found.results.length === 0 ? (
              <p className={styles.none}>
                {found.total === 0
                  ? t('none', { words: query.words })
                  : t.rich('pastTheEnd', {
                      link: (chunks) => (
                        <a href={changed(query, { page: lastPageOf(found.total) })}>{chunks}</a>
                      ),
                    })}
              </p>
            ) : (
              <>
                <ResultsPager query={query} total={found.total} more={found.more} />
                <ResultList results={found.results} labels={labels} />
                <ResultsPager query={query} total={found.total} more={found.more} />
              </>
            )}
          </>
        )}
        {answer === 'refused' && <p className={styles.none}>{t('none', { words: query.words })}</p>}
      </Frame>
    </PageLayout>
  );
}

/** The page of the last result, for an address typed past it. */
function lastPageOf(total: number): number {
  return Math.min(Math.ceil(total / RESULTS_PER_PAGE), LAST_PAGE);
}

/**
 * "Pesquisar novamente:", with the tab and filters of this search kept, and how the safety filter
 * stands, linked to where it is changed.
 */
async function SearchAgain({ query, filtered }: { query: SearchQuery; filtered: boolean }) {
  const t = await getTranslations('Search');
  return (
    <search>
      <form className={styles.again} action="/search">
        {keptFields(query, ['q', 'page']).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <label htmlFor="search-again">{t('again')}</label>
        <span className={styles.words}>
          <input
            id="search-again"
            type="search"
            name="q"
            defaultValue={query.words}
            maxLength={MAX_QUERY_LENGTH}
            required
          />
          <a href={settingsLink('general')}>{t(filtered ? 'filterOn' : 'filterOff')}</a>
        </span>
        <SmallButton>{t('search')}</SmallButton>
      </form>
    </search>
  );
}

async function answerOf(
  viewerId: string,
  query: SearchQuery,
  hideUnsafe: boolean,
): Promise<Answer> {
  try {
    // A filter typed into the address that no list has: nothing is found by it.
    return await unlessInvalid(
      search().search({
        viewerId,
        query: query.words,
        tab: TABS[query.tab],
        page: query.page,
        filters: query.filters,
        // "filtro de segurança", on unless the person turned it off.
        hideUnsafe,
      }),
      'refused' as const,
    );
  } catch (error) {
    console.error('Busca did not answer:', error);
    return 'down';
  }
}
