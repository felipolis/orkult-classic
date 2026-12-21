import { DIRECTORY_PAGE } from '@orkult/contracts/app-rules';
import type { AppCard } from '@orkult/contracts/apps';
import { MAX_QUERY_LENGTH, MOST_RESULTS } from '@orkult/contracts/search-rules';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AppRows, SideApps } from '../../apps/app-rows.tsx';
import { AppSearch } from '../../apps/app-search.tsx';
import { developersLink, directoryLink } from '../../apps/links.ts';
import { pageOf } from '../../communities/page-nav.tsx';
import { PageLayout } from '../../page/page-layout.tsx';
import { fullName, profileLink } from '../../people/names.ts';
import { requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { apps } from '../../server/apps.ts';
import { unlessInvalid } from '../../server/connect.ts';
import { search } from '../../server/search.ts';
import styles from './directory.module.css';

type DirectoryPageProps = { searchParams: Promise<{ page?: string; q?: string | string[] }> };

/** Pages of results there are, ten a page up to the thousandth. */
const LAST_RESULTS_PAGE = Math.ceil(MOST_RESULTS / DIRECTORY_PAGE);

export async function generateMetadata({ searchParams }: DirectoryPageProps): Promise<Metadata> {
  const t = await getTranslations('Directory');
  const words = wordsOf((await searchParams).q);
  return { title: words ? t('resultsTitle', { words }) : t('title') };
}

/** What "pesquisar aplicativos" found, or that Busca is down. */
type Found = { cards: AppCard[]; total: number; more: boolean } | 'down';

/**
 * "diretório de aplicativos" (oct/2008): the most used apps ten a page, and at the right the apps
 * of one's friends and the latest approved. "pesquisar aplicativos" puts what it found in place
 * of "mais popular".
 */
export default async function DirectoryPage({ searchParams }: DirectoryPageProps) {
  const person = await requirePerson();
  const t = await getTranslations('Directory');
  const params = await searchParams;
  const words = wordsOf(params.q);
  const number = Math.min(pageOf(params.page), words ? LAST_RESULTS_PAGE : Number.MAX_SAFE_INTEGER);
  const [{ popular, hasNext, newest, fromFriends }, found] = await Promise.all([
    apps().directory({ viewerId: person.account.userId, page: words ? 0 : number - 1 }),
    words ? find(words, number) : undefined,
  ]);
  const directory = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={profileLink(person.account.userId)}>{fullName(person.profile.card)}</a> &gt;{' '}
    </>
  );
  const trail = words ? (
    <>
      {directory}
      <a href={directoryLink()}>{t('title')}</a> &gt; {t('results')}
    </>
  ) : (
    <>
      {directory}
      {t('title')}
    </>
  );
  const nextPage = words
    ? typeof found === 'object' &&
      number < LAST_RESULTS_PAGE &&
      number * DIRECTORY_PAGE < found.total
    : hasNext;

  return (
    <PageLayout
      signedInAs={person.account.email}
      side={<PersonColumn owner={person.profile} />}
      end={
        <>
          {fromFriends.length > 0 && (
            <Frame title={t('fromFriends')}>
              <SideApps cards={fromFriends} />
            </Frame>
          )}
          {newest.length > 0 && (
            <Frame title={t('newest')}>
              <SideApps cards={newest} />
            </Frame>
          )}
        </>
      }
    >
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={trail}
        tools={<AppSearch words={words} />}
      >
        <p className={styles.developers}>
          {t.rich('developers', { link: (text) => <a href={developersLink()}>{text}</a> })}
        </p>
      </Frame>
      <Frame
        title={
          <span className={styles.listTitle}>
            {words ? (
              <span>
                {t.rich('resultsFor', {
                  words,
                  q: (text) => <q className={styles.words}>{text}</q>,
                })}
                {typeof found === 'object' && found.total > 0 && (
                  <span className={styles.count}>
                    {' '}
                    {found.more
                      ? t('countMore', { count: found.total })
                      : t('count', { count: found.total })}
                  </span>
                )}
              </span>
            ) : (
              t('popular')
            )}
            {(number > 1 || nextPage) && (
              <nav className={styles.pages} aria-label={t('pages')}>
                {number > 1 ? (
                  <a href={directoryLink(number - 1, words)}>&lt; {t('previous')}</a>
                ) : (
                  <span>&lt; {t('previous')}</span>
                )}
                <span className={styles.bar}>|</span>
                {nextPage ? (
                  <a href={directoryLink(number + 1, words)}>{t('next')} &gt;</a>
                ) : (
                  <span>{t('next')} &gt;</span>
                )}
              </nav>
            )}
          </span>
        }
      >
        {words ? <Results found={found} words={words} /> : <Popular cards={popular} />}
      </Frame>
    </PageLayout>
  );
}

async function Popular({ cards }: { cards: AppCard[] }) {
  const t = await getTranslations('Directory');
  return cards.length === 0 ? (
    <p className={styles.empty}>{t('none')}</p>
  ) : (
    <AppRows cards={cards} />
  );
}

async function Results({ found, words }: { found: Found | undefined; words: string }) {
  const t = await getTranslations('Directory');
  if (found === 'down') return <p className={styles.empty}>{t('down')}</p>;
  if (found && !found.cards.length && found.total > 0) {
    // An address typed past the last page.
    const last = Math.min(Math.ceil(found.total / DIRECTORY_PAGE), LAST_RESULTS_PAGE);
    return (
      <p className={styles.empty}>
        {t.rich('pastTheEnd', { link: (text) => <a href={directoryLink(last, words)}>{text}</a> })}
      </p>
    );
  }
  if (!found?.cards.length) {
    return (
      <p className={styles.empty}>
        {t.rich('notFound', {
          words,
          link: (text) => <a href={directoryLink()}>{text}</a>,
        })}
      </p>
    );
  }
  return <AppRows cards={found.cards} />;
}

/** The words typed, as Busca takes them; none when only spaces. */
function wordsOf(q: string | string[] | undefined): string {
  return (Array.isArray(q) ? q[0] : q)?.trim().slice(0, MAX_QUERY_LENGTH) ?? '';
}

/** A page of what Busca found, with the cards Apps has of it, in Busca's order. */
async function find(words: string, page: number): Promise<Found> {
  try {
    const answer = await unlessInvalid(search().searchApps({ query: words, page }), undefined);
    if (!answer?.appIds.length) return { cards: [], total: answer?.total ?? 0, more: false };
    const { cards } = await apps().getCards({ appIds: answer.appIds });
    return { cards, total: answer.total, more: answer.more };
  } catch (error) {
    console.error('Busca did not answer:', error);
    return 'down';
  }
}
