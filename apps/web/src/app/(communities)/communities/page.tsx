import { Role } from '@orkult/contracts/communities';
import { Frame, LinkButton, SmallButtonLink, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { CommunityPhoto } from '@/features/communities/community-photo.tsx';
import {
  communitiesLink,
  communityLink,
  createCommunityLink,
  requestsLink,
} from '@/features/communities/links.ts';
import { leave } from '@/features/communities/members/actions.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { communities } from '@/server/communities.ts';
import styles from './communities.module.css';

type CommunitiesPageProps = {
  searchParams: Promise<{ uid?: string; tab?: string; page?: string; note?: string }>;
};

export async function generateMetadata({ searchParams }: CommunitiesPageProps): Promise<Metadata> {
  const t = await getTranslations('Communities');
  const page = await pageOwner((await searchParams).uid);
  return {
    title: page?.own === false ? t('theirs', { name: page.owner.card.firstName }) : t('mine'),
  };
}

/**
 * Someone's communities by name, 20 a page; on another's, the tab "comunidades em comum" (ago/2007).
 * One's own list is where one leaves them and sees who waits to join [the list itself is inferred].
 */
export default async function CommunitiesPage({ searchParams }: CommunitiesPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Communities');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const common = !own && params.tab === 'common';
  const number = pageOf(params.page);

  const [list, relation] = await Promise.all([
    owner.reduced
      ? { rows: [], total: 0 }
      : common
        ? communities()
            .listCommonCommunities({ userId: viewerId, otherId: ownerId, page: number })
            .then(({ communities: cards, total }) => ({
              rows: cards.map((card) => ({ card, role: Role.ROLE_MEMBER, waiting: 0 })),
              total,
            }))
        : communities()
            .listCommunitiesOf({ userId: ownerId, page: number })
            .then(({ communities: memberships, total }) => ({
              rows: memberships.flatMap(({ community, role, waitingRequests }) =>
                community ? [{ card: community, role, waiting: waitingRequests }] : [],
              ),
              total,
            })),
    own ? undefined : relationBetween(viewerId, ownerId),
  ]);
  const title = own ? t('mine') : t('theirs', { name: owner.card.firstName });
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      {own ? t('mine') : <a href={profileLink(ownerId)}>{fullName(owner.card)}</a>}
      {!own && <> &gt; {t(common ? 'common' : 'communities')}</>}
    </>
  );
  const link = (to: number) => communitiesLink(own ? undefined : ownerId, { common, page: to });

  return (
    <PageLayout
      signedInAs={person.account}
      tab={own ? 'communities' : undefined}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame
        title={
          <>
            {title} {!owner.reduced && <span className={styles.count}>({list.total})</span>}
          </>
        }
        heading="h1"
        trail={trail}
      >
        <CommunityNote note={params.note} />
        {own ? (
          <div className={styles.create}>
            <SmallButtonLink href={createCommunityLink}>{t('create')}</SmallButtonLink>
          </div>
        ) : (
          <Tabs
            label={t('tabs')}
            current={common ? 'common' : 'all'}
            tabs={[
              { key: 'all', label: title, href: communitiesLink(ownerId) },
              {
                key: 'common',
                label: t('common'),
                href: communitiesLink(ownerId, { common: true }),
              },
            ]}
          />
        )}
        <PageNav page={number} total={list.total} link={link} />
        {list.rows.length === 0 ? (
          <p className={styles.empty}>
            {owner.reduced
              ? t('hidden', { name: owner.card.firstName })
              : t(common ? 'noneCommon' : own ? 'noneMine' : 'noneTheirs')}
          </p>
        ) : (
          <ul className={styles.list}>
            {list.rows.map(({ card, role, waiting }) => (
              <li key={card.id}>
                <a className={styles.photo} href={communityLink(card.id)}>
                  <CommunityPhoto community={card} size="small" />
                </a>
                <div className={styles.about}>
                  <a className={styles.name} href={communityLink(card.id)}>
                    {card.name}
                  </a>
                  <span className={styles.members}>
                    {t('members', { count: card.memberCount })}
                    {role === Role.ROLE_OWNER && ` · ${t('owner')}`}
                    {role === Role.ROLE_MODERATOR && ` · ${t('moderator')}`}
                  </span>
                  {own && waiting > 0 && (
                    <a className={styles.waiting} href={requestsLink(card.id)}>
                      {t('waiting', { count: waiting })}
                    </a>
                  )}
                </div>
                {own && role !== Role.ROLE_OWNER && (
                  <form action={leave} className={styles.leave}>
                    <input type="hidden" name="cmm" value={card.id} />
                    <input type="hidden" name="back" value="list" />
                    <LinkButton>{t('leave')}</LinkButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}
