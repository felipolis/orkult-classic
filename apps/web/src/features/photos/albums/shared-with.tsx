import type { Album } from '@orkult/contracts/media';
import { getTranslations } from 'next-intl/server';
import { media } from '@/server/media.ts';
import { shareAlbumLink } from '../links.ts';
import { audienceName } from './audience.ts';
import styles from './shared-with.module.css';

/** "compartilhado com 2 amigos e 1 contato", at the top right of one's own album (dez/2008). */
export async function SharedWith({ album }: { album: Album }) {
  const t = await getTranslations('SharedWith');
  const { shares } = await media().listShares({ ownerId: album.ownerId, albumId: album.id });
  const audience = audienceName(album.audience);
  const who = audience === 'chosen' ? t('chosen', { count: album.chosenIds.length }) : t(audience);
  return (
    <a className={styles.shared} href={shareAlbumLink(album.id)}>
      <b>{t('with')}</b> {shares.length > 0 ? t('andContacts', { who, count: shares.length }) : who}
    </a>
  );
}
