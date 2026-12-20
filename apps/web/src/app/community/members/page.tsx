import { Role, Standing } from '@orkult/contracts/communities';
import { Frame, LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { offerOwnership, setModerator } from '../../../communities/actions.ts';
import { communityView } from '../../../communities/community.ts';
import { CommunityColumn } from '../../../communities/community-column.tsx';
import { CommunityNote } from '../../../communities/community-note.tsx';
import { communityLink, membersLink } from '../../../communities/links.ts';
import { PageNav, pageOf } from '../../../communities/page-nav.tsx';
import { PageLayout } from '../../../page/page-layout.tsx';
import { fullName, profileLink } from '../../../people/names.ts';
import { cardsOf } from '../../../people/person.ts';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { communities } from '../../../server/communities.ts';
import styles from '../community-lists.module.css';

type MembersPageProps = {
  searchParams: Promise<{ cmm?: string; page?: string; note?: string }>;
};

export async function generateMetadata({ searchParams }: MembersPageProps): Promise<Metadata> {
  const view = await communityView((await searchParams).cmm);
  const t = await getTranslations('Members');
  return { title: view ? `${view.community.name} - ${t('title')}` : t('title') };
}

/**
 * "ver membros", the newest first; its owner grants and takes away "privilégios de moderador"
 * (Help 48518, mar/2008) and passes the community on from here [the list's look is inferred].
 */
export default async function MembersPage({ searchParams }: MembersPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view) notFound();
  const t = await getTranslations('Members');
  const { community } = view;
  const number = pageOf(params.page);
  const { members, total } = await communities().listMembers({
    communityId: community.id,
    page: number,
  });
  const cards = await cardsOf(members.map(({ userId }) => userId));
  const cardOf = new Map(cards.map((card) => [card.userId, card]));
  const owns = view.standing === Standing.STANDING_OWNER;
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={communityLink(community.id)}>{community.name}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={view.person.account.email} side={<CommunityColumn view={view} />}>
      <Frame
        title={
          <>
            {t('title')} <span className={styles.count}>({total})</span>
          </>
        }
        heading="h1"
        trail={trail}
      >
        <CommunityNote note={params.note} />
        <PageNav page={number} total={total} link={(to) => membersLink(community.id, to)} />
        <ul className={styles.list}>
          {members.map(({ userId, role }) => {
            const card = cardOf.get(userId);
            if (!card) return null;
            return (
              <li key={userId}>
                <a href={profileLink(userId)}>
                  <PersonPhoto card={card} size="mini" />
                </a>
                <div className={styles.about}>
                  <a href={profileLink(userId)}>{fullName(card)}</a>
                  {role !== Role.ROLE_MEMBER && (
                    <span className={styles.role}>
                      {t(role === Role.ROLE_OWNER ? 'owner' : 'moderator')}
                    </span>
                  )}
                </div>
                {owns && role !== Role.ROLE_OWNER && (
                  <div className={styles.actions}>
                    <form action={setModerator}>
                      <input type="hidden" name="cmm" value={community.id} />
                      <input type="hidden" name="uid" value={userId} />
                      <input type="hidden" name="page" value={number} />
                      <LinkButton
                        name="moderator"
                        value={role === Role.ROLE_MODERATOR ? 'revoke' : 'grant'}
                      >
                        {t(role === Role.ROLE_MODERATOR ? 'revoke' : 'grant')}
                      </LinkButton>
                    </form>
                    <form action={offerOwnership}>
                      <input type="hidden" name="cmm" value={community.id} />
                      <input type="hidden" name="uid" value={userId} />
                      <input type="hidden" name="page" value={number} />
                      <LinkButton>{t('transfer')}</LinkButton>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Frame>
    </PageLayout>
  );
}
