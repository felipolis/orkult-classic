import { MAX_QUERY_LENGTH } from '@orkult/contracts/search-rules';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import magnifier from '@/features/search/icons/magnifier.png';
import styles from './app-search.module.css';

/**
 * "pesquisar aplicativos" at the top right of the directory (oct/2008): a rounded box with the
 * magnifying glass inside it. A plain form, so it works whatever Busca is doing.
 */
export async function AppSearch({ words }: { words: string }) {
  const t = await getTranslations('Directory');
  return (
    <search>
      <form className={styles.box} action="/apps">
        <input
          className={styles.words}
          type="search"
          name="q"
          defaultValue={words}
          placeholder={t('search')}
          aria-label={t('search')}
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
