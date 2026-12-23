import { getTranslations } from 'next-intl/server';
import { StepNav } from '@/components/step-nav.tsx';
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
    <div className={styles.pager}>
      <StepNav
        label={t('pages')}
        steps={[
          { text: t('first'), to: first },
          { text: `${t('next')} >`, to: next },
        ]}
      />
    </div>
  );
}
