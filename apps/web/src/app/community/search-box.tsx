import { MAX_QUERY_LENGTH } from '@orkult/contracts/search-rules';
import { SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import styles from './community-lists.module.css';

type SearchBoxProps = { action: string; communityId: string; words?: string; label: string };

/** Words to look for from a page of a community. A plain form: its answer is another page. */
export async function SearchBox({ action, communityId, words, label }: SearchBoxProps) {
  const t = await getTranslations('Search');
  return (
    <search>
      <form action={action} className={styles.search}>
        <input type="hidden" name="cmm" value={communityId} />
        <label htmlFor="community-search">{label}</label>
        <input
          id="community-search"
          type="search"
          name="q"
          defaultValue={words}
          maxLength={MAX_QUERY_LENGTH}
          required
        />
        <SmallButton>{t('search')}</SmallButton>
      </form>
    </search>
  );
}
