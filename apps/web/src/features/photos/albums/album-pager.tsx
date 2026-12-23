import { PHOTOS_PER_PAGE } from '@orkult/contracts/media-rules';
import { getTranslations } from 'next-intl/server';
import { StepNav } from '@/components/step-nav.tsx';
import styles from './album-pager.module.css';

type AlbumPagerProps = { page: number; total: number; link: (page: number) => string };

/** "exibindo 1-12 de 46" over "primeira | < anterior | próxima > | última" (dez/2008). */
export async function AlbumPager({ page, total, link }: AlbumPagerProps) {
  if (total === 0) return null;
  const t = await getTranslations('AlbumPager');
  const last = lastAlbumPage(total);
  return (
    <div className={styles.pager}>
      <span>
        {t.rich('showing', {
          first: (page - 1) * PHOTOS_PER_PAGE + 1,
          last: Math.min(page * PHOTOS_PER_PAGE, total),
          total,
          b: (chunks) => <b>{chunks}</b>,
        })}
      </span>
      {last > 1 && (
        <StepNav
          label={t('pages')}
          steps={[
            { text: t('first'), to: page > 1 && link(1) },
            { text: `< ${t('previous')}`, to: page > 1 && link(page - 1) },
            { text: `${t('next')} >`, to: page < last && link(page + 1) },
            { text: t('last'), to: page < last && link(last) },
          ]}
        />
      )}
    </div>
  );
}

/** The last page of an album of so many photos. */
export function lastAlbumPage(total: number): number {
  return Math.max(1, Math.ceil(total / PHOTOS_PER_PAGE));
}
