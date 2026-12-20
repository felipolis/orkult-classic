import { COMMUNITIES_BOX_SIZE } from '@orkult/contracts/community-rules';
import { Frame, SmallButtonLink } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { communities } from '../server/communities.ts';
import styles from './communities-box.module.css';
import { CommunityPhoto } from './community-photo.tsx';
import { communitiesLink, communityLink } from './links.ts';

type CommunitiesBoxProps = { ownerId: string; own: boolean };

/**
 * "minhas comunidades (18)": six in a grid of 3 × 2 on the right of the home (captures of 2008),
 * with "ver todas" and "gerenciar"; someone else's profile alike [inferred there].
 */
export async function CommunitiesBox({ ownerId, own }: CommunitiesBoxProps) {
  const t = await getTranslations('CommunitiesBox');
  const list = await communities()
    .listCommunitiesOf({ userId: ownerId, page: 1 })
    .catch(() => undefined);
  // Comunidades away: the page shows without the box.
  if (!list) return null;
  const shown = list.communities.slice(0, COMMUNITIES_BOX_SIZE);
  const title = (
    <>
      {t(own ? 'mine' : 'theirs')} <span className={styles.count}>({list.total})</span>
    </>
  );
  const footer = (
    <>
      <a href={communitiesLink(own ? undefined : ownerId)}>{t('seeAll')}</a>
      {own && <SmallButtonLink href={communitiesLink()}>{t('manage')}</SmallButtonLink>}
    </>
  );

  return (
    <Frame title={title} footer={list.total > 0 ? footer : undefined}>
      {shown.length === 0 ? (
        <p className={styles.empty}>{t(own ? 'noneMine' : 'noneTheirs')}</p>
      ) : (
        <ul className={styles.grid}>
          {shown.map(({ community }) =>
            community ? (
              <li key={community.id} className={styles.tile}>
                <a className={styles.thumb} href={communityLink(community.id)}>
                  <CommunityPhoto photo={community.photo} name={community.name} size="small" />
                </a>
                <a href={communityLink(community.id)}>
                  {community.name} <span className={styles.members}>({community.memberCount})</span>
                </a>
              </li>
            ) : null,
          )}
        </ul>
      )}
    </Frame>
  );
}
