import { LinkButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { CrushItems } from '@/features/crushes/crush-items.tsx';
import { ignore, setBookmark, stopIgnoring } from '@/features/friends/actions.ts';
import styles from './more-menu.module.css';

type MoreMenuProps = { uid: string; ignoring: boolean; bookmarked: boolean };

/**
 * "mais »": opens when the pointer is over it, as in 2008, or when it has the keyboard. The
 * Portuguese words of its items are inferred.
 */
export async function MoreMenu({ uid, ignoring, bookmarked }: MoreMenuProps) {
  const t = await getTranslations('PersonColumn');

  return (
    <div className={styles.menu}>
      <button type="button" className={styles.more} aria-haspopup="true">
        {t('more')}
      </button>
      <ul className={styles.items}>
        <CrushItems uid={uid} />
        <li>
          {bookmarked ? (
            <span className={styles.done}>{t('bookmarked')}</span>
          ) : (
            <form action={setBookmark}>
              <input type="hidden" name="uid" value={uid} />
              <input type="hidden" name="on" value="yes" />
              <LinkButton>{t('bookmark')}</LinkButton>
            </form>
          )}
        </li>
        <li>
          <form action={ignoring ? stopIgnoring : ignore}>
            <input type="hidden" name="uid" value={uid} />
            <input type="hidden" name="back" value="profile" />
            <LinkButton>{t(ignoring ? 'stopIgnoring' : 'ignore')}</LinkButton>
          </form>
        </li>
      </ul>
    </div>
  );
}
