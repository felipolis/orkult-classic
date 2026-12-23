import { Role } from '@orkult/contracts/communities';
import { LinkButton, SmallButton, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { communityView, isModerator, ROLE_NAMES } from '@/features/communities/community.ts';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { memberLink, membersLink } from '@/features/communities/links.ts';
import { manageMember, offerOwnership, setRole } from '@/features/communities/members/actions.ts';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';
import styles from './member.module.css';

type MemberPageProps = {
  searchParams: Promise<{ cmm?: string; uid?: string; note?: string; confirm?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('ManageMember'))('title') };
}

/**
 * What the icon beside a name opens (CommMemberManage of 2008, Help 16608): transfer the
 * community, "privilégios de moderador", remove, ban and delete every post of the person. Only
 * what the viewer may do about them is here.
 */
export default async function MemberPage({ searchParams }: MemberPageProps) {
  const { cmm, uid = '', note, confirm } = await searchParams;
  const view = await communityView(cmm);
  if (!view || !isModerator(view.standing)) notFound();
  const { community, person } = view;
  const [found, [card]] = await Promise.all([
    unlessInvalid(
      communities().getMember({
        communityId: community.id,
        viewerId: person.account.userId,
        memberId: uid,
      }),
      undefined,
    ),
    unlessInvalid(cardsOf([uid]), []),
  ]);
  const powers = found?.powers;
  if (!found || !powers || !card || !Object.values(powers).includes(true)) notFound();
  const t = await getTranslations('ManageMember');
  const roles = await getTranslations('Members');
  const name = fullName(card);
  const role = ROLE_NAMES[found.role];
  const steps = (
    <>
      <a href={membersLink(community.id)}>{roles('title')}</a> &gt; {t('title')}
    </>
  );
  const who = (
    <>
      <input type="hidden" name="cmm" value={community.id} />
      <input type="hidden" name="uid" value={uid} />
    </>
  );

  if (confirm === 'posts' && powers.deletePosts) {
    return (
      <SectionPage view={view} title={t('title')} steps={steps}>
        <form action={manageMember} className={styles.confirm}>
          {who}
          <input type="hidden" name="act" value="deletePosts" />
          <p>{t.rich('confirmPosts', { name, b: (chunks) => <b>{chunks}</b> })}</p>
          <p className={styles.explain}>{t('confirmPostsHint')}</p>
          <div className={styles.buttons}>
            <SmallButton>{t('yes')}</SmallButton>
            <SmallButtonLink href={memberLink(community.id, uid)}>{t('no')}</SmallButtonLink>
          </div>
        </form>
      </SectionPage>
    );
  }

  const rows: ReactNode[] = [];
  const row = (key: string, action: ReactNode, explain: string) =>
    rows.push(
      <li key={key}>
        {action}
        <span className={styles.explain}>{explain}</span>
      </li>,
    );
  if (powers.handOver) {
    row(
      'transfer',
      <form action={offerOwnership}>
        {who}
        <LinkButton>{t('transfer')}</LinkButton>
      </form>,
      t('transferHint'),
    );
  }
  if (powers.setModerator) {
    const moderates = found.role === Role.ROLE_MODERATOR;
    row(
      'moderator',
      <form action={setRole}>
        {who}
        <LinkButton name="role" value={moderates ? 'member' : 'moderator'}>
          {t(moderates ? 'revokeModerator' : 'grantModerator')}
        </LinkButton>
      </form>,
      t('moderatorHint'),
    );
  }
  if (powers.setCoOwner) {
    const owns = found.role === Role.ROLE_CO_OWNER;
    row(
      'coOwner',
      <form action={setRole}>
        {who}
        <LinkButton name="role" value={owns ? 'member' : 'coOwner'}>
          {t(owns ? 'revokeCoOwner' : 'grantCoOwner')}
        </LinkButton>
      </form>,
      t('coOwnerHint'),
    );
  }
  const managing = (act: 'remove' | 'ban' | 'unban') => (
    <form action={manageMember}>
      {who}
      <LinkButton name="act" value={act}>
        {t(`acts.${act}`)}
      </LinkButton>
    </form>
  );
  if (powers.remove) row('remove', managing('remove'), t('removeHint'));
  if (powers.ban) {
    if (found.banned) row('unban', managing('unban'), t('unbanHint'));
    else row('ban', managing('ban'), t('banHint'));
  }
  if (powers.deletePosts) {
    row(
      'posts',
      <a href={memberLink(community.id, uid, 'posts')}>{t('deletePosts')}</a>,
      t('deletePostsHint'),
    );
  }

  return (
    <SectionPage view={view} title={t('title')} steps={steps}>
      <CommunityNote note={note} />
      <div className={styles.person}>
        <a href={profileLink(uid)}>
          <PersonPhoto card={card} size="small" />
        </a>
        <div>
          <a className={styles.name} href={profileLink(uid)}>
            {name}
          </a>
          <p className={styles.explain}>
            {found.banned ? t('isBanned') : role ? roles(role) : t('isOutside')}
          </p>
        </div>
      </div>
      <ul className={styles.actions}>{rows}</ul>
    </SectionPage>
  );
}
