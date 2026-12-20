import { getTranslations } from 'next-intl/server';
import styles from './pager.module.css';

type PagerProps = {
  /** Whether this is a later page: then "primeira" leads back. */
  first: string | false;
  /** The next page, when there is one. */
  next: string | false;
};

/** "primeira | próxima >", grey where there is no page to go to, as the pages of scraps. */
export async function Pager({ first, next }: PagerProps) {
  const t = await getTranslations('Updates');
  return (
    <nav className={styles.pager} aria-label={t('pages')}>
      {first ? <a href={first}>{t('first')}</a> : <span>{t('first')}</span>}
      {next ? <a href={next}>{t('next')} &gt;</a> : <span>{t('next')} &gt;</span>}
    </nav>
  );
}
