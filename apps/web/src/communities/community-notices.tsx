import { getTranslations } from 'next-intl/server';
import { communities } from '../server/communities.ts';
import styles from './community-notices.module.css';
import { communitiesLink, transfersLink } from './links.ts';

/**
 * On the home page: "Uma comunidade foi transferida para você. Aceitar ou recusar esta
 * transferência" (captures of 2008), and the requests to join waiting for a moderator [inferred].
 */
export async function CommunityNotices({ userId }: { userId: string }) {
  const pending = await communities()
    .getPending({ userId })
    .catch(() => undefined);
  if (!pending || (pending.ownershipOffers === 0 && pending.joinRequests === 0)) return null;
  const t = await getTranslations('CommunityNotices');
  return (
    <>
      {pending.ownershipOffers > 0 && (
        <p className={styles.notice}>
          {t('transferred', { count: pending.ownershipOffers })}{' '}
          <a href={transfersLink}>{t('answerTransfer', { count: pending.ownershipOffers })}</a>
        </p>
      )}
      {pending.joinRequests > 0 && (
        <p className={styles.notice}>
          <a href={communitiesLink()}>{t('requests', { count: pending.joinRequests })}</a>
        </p>
      )}
    </>
  );
}
