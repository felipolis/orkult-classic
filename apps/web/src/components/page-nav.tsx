import { PER_PAGE } from '@orkult/contracts/community-rules';
import { getTranslations } from 'next-intl/server';
import styles from './page-nav.module.css';

type PageNavProps = {
  page: number;
  total: number;
  /** The address of another page of the same list. */
  link: (page: number) => string;
  perPage?: number;
};

/** "< anterior  mostrando 21-40 de 133  próxima >", as the list of friends of 2008. */
export async function PageNav({ page, total, link, perPage = PER_PAGE }: PageNavProps) {
  if (total === 0) return null;
  const t = await getTranslations('PageNav');
  const pages = Math.max(1, Math.ceil(total / perPage));
  return (
    <nav className={styles.pages} aria-label={t('pages')}>
      {page > 1 && <a href={link(page - 1)}>&lt; {t('previous')}</a>}
      <span>
        {t('showing', {
          first: Math.min((page - 1) * perPage + 1, total),
          last: Math.min(page * perPage, total),
          total,
        })}
      </span>
      {page < pages && <a href={link(page + 1)}>{t('next')} &gt;</a>}
    </nav>
  );
}

/** The page an address asks for: a number from 1 on, whatever was typed. */
export function pageOf(value: string | undefined): number {
  return Math.max(1, Math.min(10_000, Math.trunc(Number(value)) || 1));
}
