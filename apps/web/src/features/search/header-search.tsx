import { MAX_QUERY_LENGTH } from '@orkult/contracts/search-rules';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import styles from './header-search.module.css';
import magnifier from './icons/magnifier.png';

/**
 * "pesquisa do orkut" at the right end of the blue bar (nov/2008): the words, and the
 * magnifying glass that sends them. A plain form, so it works whatever Busca is doing.
 */
export function HeaderSearch() {
  const t = useTranslations('Search');
  return (
    <search>
      <form className={styles.box} action="/search">
        <input
          className={styles.words}
          type="search"
          name="q"
          placeholder={t('placeholder')}
          aria-label={t('placeholder')}
          maxLength={MAX_QUERY_LENGTH}
          required
        />
        <button className={styles.go} type="submit" aria-label={t('search')}>
          <Image src={magnifier} alt="" width={16} height={16} />
        </button>
      </form>
    </search>
  );
}
