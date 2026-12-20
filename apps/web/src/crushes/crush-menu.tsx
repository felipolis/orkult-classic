import { LinkButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { getAccount } from '../account/session.ts';
import { profiles } from '../server/profiles.ts';
import { setOnList } from './actions.ts';
import styles from './crush-menu.module.css';
import { teaserLink } from './links.ts';

type Lists = { onCrushes: boolean; onHot: boolean };

/** Which lists the profile is on, for whoever is signed in; nothing when the menu is closed. */
export async function crushMenuOf(uid: string): Promise<Lists | undefined> {
  const account = await getAccount();
  if (!account) return undefined;
  const { open, onCrushes, onHot } = await profiles().getCrushMenu({
    viewerId: account.userId,
    ownerId: uid,
  });
  return open ? { onCrushes, onHot } : undefined;
}

/**
 * "mais »": opens when the pointer is over it, as in 2008, or when it has the keyboard. Only on
 * someone who filled in the personal tab. The Portuguese words of its items are inferred.
 */
export async function CrushMenu({ uid, onCrushes, onHot }: Lists & { uid: string }) {
  const t = await getTranslations('CrushMenu');

  return (
    <div className={styles.menu}>
      <button type="button" className={styles.more} aria-haspopup="true">
        {t('more')}
      </button>
      <ul className={styles.items}>
        <li>
          <a href={teaserLink(uid)}>{t('teaser')}</a>
        </li>
        <li>
          <ListItem uid={uid} list="crushes" on={onCrushes} />
        </li>
        <li>
          <ListItem uid={uid} list="hot" on={onHot} />
        </li>
      </ul>
    </div>
  );
}

async function ListItem({ uid, list, on }: { uid: string; list: 'crushes' | 'hot'; on: boolean }) {
  const t = await getTranslations('CrushMenu');
  // Taking someone off is on the lists page, as the Help of 2008 says.
  if (on) return <span className={styles.done}>{t(`${list}.on`)}</span>;
  return (
    <form action={setOnList}>
      <input type="hidden" name="uid" value={uid} />
      <input type="hidden" name="list" value={list} />
      <input type="hidden" name="on" value="yes" />
      <LinkButton>{t(`${list}.add`)}</LinkButton>
    </form>
  );
}
