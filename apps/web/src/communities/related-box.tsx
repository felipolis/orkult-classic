import { MAX_RELATED } from '@orkult/contracts/community-rules';
import { Frame, LinkButton, SmallButtonLink } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { communities } from '../server/communities.ts';
import { removeRelated } from './actions.ts';
// The same grid as "minhas comunidades".
import styles from './communities-box.module.css';
import { type CommunityView, isOwner } from './community.ts';
import { CommunityPhoto } from './community-photo.tsx';
import { communityLink, relatedLink } from './links.ts';

/**
 * "comunidades relacionadas" on the right of a community (Help 13643 and 13644, 2008): found by
 * the members in common; its owner removes any of them, and adds others while there are fewer
 * than nine.
 */
export async function RelatedBox({ view }: { view: CommunityView }) {
  const t = await getTranslations('Related');
  const communityId = view.community.id;
  const { communities: related } = await communities().listRelated({ communityId });
  const owns = isOwner(view.standing);
  if (related.length === 0 && !owns) return null;

  return (
    <Frame
      title={t('title')}
      footer={
        owns && related.length < MAX_RELATED ? (
          <SmallButtonLink href={relatedLink(communityId)}>{t('add')}</SmallButtonLink>
        ) : undefined
      }
    >
      {related.length === 0 ? (
        <p className={styles.empty}>{t('none')}</p>
      ) : (
        <ul className={styles.grid}>
          {related.map((community) => (
            <li key={community.id} className={owns ? styles.managed : styles.tile}>
              <a className={styles.thumb} href={communityLink(community.id)}>
                <CommunityPhoto community={community} size="small" />
              </a>
              <a className={styles.shortName} href={communityLink(community.id)}>
                {community.name} <span className={styles.members}>({community.memberCount})</span>
              </a>
              {owns && (
                <form action={removeRelated}>
                  <input type="hidden" name="cmm" value={communityId} />
                  <input type="hidden" name="related" value={community.id} />
                  <LinkButton aria-label={t('removeThis', { name: community.name })}>
                    {t('remove')}
                  </LinkButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </Frame>
  );
}
