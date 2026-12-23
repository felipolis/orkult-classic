import { LinkButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { getAccount } from '@/features/account/session.ts';
import { profiles } from '@/server/profiles.ts';
import { setOnList } from './actions.ts';
import styles from './crush-items.module.css';
import { teaserLink } from './links.ts';

/**
 * The first items of "mais »" on a profile: a teaser and the two lists. Only on someone who
 * filled in the personal tab; none otherwise.
 */
export async function CrushItems({ uid }: { uid: string }) {
  const account = await getAccount();
  if (!account) return null;
  const { open, onCrushes, onHot } = await profiles().getCrushMenu({
    viewerId: account.userId,
    ownerId: uid,
  });
  if (!open) return null;
  const t = await getTranslations('CrushItems');

  return (
    <>
      <li>
        <a href={teaserLink(uid)}>{t('teaser')}</a>
      </li>
      <li>
        <ListItem uid={uid} list="crushes" on={onCrushes} />
      </li>
      <li>
        <ListItem uid={uid} list="hot" on={onHot} />
      </li>
    </>
  );
}

async function ListItem({ uid, list, on }: { uid: string; list: 'crushes' | 'hot'; on: boolean }) {
  const t = await getTranslations('CrushItems');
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
