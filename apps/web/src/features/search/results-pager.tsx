import { MOST_RESULTS, RESULTS_PER_PAGE } from '@orkult/contracts/search-rules';
import { getTranslations } from 'next-intl/server';
import { type SearchQuery, searchLink } from './query.ts';
import styles from './results-pager.module.css';

/** How many page numbers the pager shows at once, as "1 2 3 4 5 >" (nov/2008). */
const NUMBERS = 5;

type ResultsPagerProps = { query: SearchQuery; total: number; more: boolean };

/** "Resultados 1 - 12 de mais de 1000", and the numbers of the pages around this one. */
export async function ResultsPager({ query, total, more }: ResultsPagerProps) {
  const t = await getTranslations('Search');
  const pages = Math.ceil(Math.min(total, MOST_RESULTS) / RESULTS_PER_PAGE);
  const first = Math.max(1, Math.min(query.page - Math.floor(NUMBERS / 2), pages - NUMBERS + 1));
  const numbers = Array.from({ length: Math.min(NUMBERS, pages) }, (_, index) => first + index);
  const link = (page: number) => searchLink({ ...query, page });
  return (
    <div className={styles.pager}>
      <span>
        {t.rich('showing', {
          first: (query.page - 1) * RESULTS_PER_PAGE + 1,
          last: Math.min(query.page * RESULTS_PER_PAGE, total),
          total,
          more: String(more),
          b: (chunks) => <b>{chunks}</b>,
        })}
      </span>
      {pages > 1 && (
        <nav className={styles.numbers} aria-label={t('pages')}>
          {query.page > 1 && (
            <a href={link(query.page - 1)} aria-label={t('previous')}>
              &lt;
            </a>
          )}
          {numbers.map((page) =>
            page === query.page ? (
              <b key={page} aria-current="page">
                {page}
              </b>
            ) : (
              <a key={page} href={link(page)}>
                {page}
              </a>
            ),
          )}
          {query.page < pages && (
            <a href={link(query.page + 1)} aria-label={t('next')}>
              &gt;
            </a>
          )}
        </nav>
      )}
    </div>
  );
}
