import { type Community, SectionMode, Standing } from '@orkult/contracts/communities';
import { Frame, LinkButton } from '@orkult/ui';
import Image, { type StaticImageData } from 'next/image';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { writeMessageLink } from '@/features/messages/links.ts';
import { reportLink } from '@/features/moderation/links.ts';
import reportIcon from '@/features/people/icons/report.png';
import {
  type CommunityView,
  isMember,
  isModerator,
  isOwner,
  messagesMembers,
} from './community.ts';
import styles from './community-column.module.css';
import { CommunityPhoto } from './community-photo.tsx';
import eventsIcon from './icons/events.png';
import forumIcon from './icons/forum.png';
import membersIcon from './icons/members.png';
import pollsIcon from './icons/polls.png';
import {
  communityLink,
  editCommunityLink,
  eventsLink,
  forumLink,
  inviteLink,
  membersLink,
  pollsLink,
  requestsLink,
  transfersLink,
} from './links.ts';
import { claimOwnership, join, leave } from './members/actions.ts';

/**
 * The left column of a community (out/2008): its photo, its name, "(1.873 membros)", then fórum,
 * enquetes, eventos and membros. Under them, what the person signed in can do there
 * [the place of "participar" is reported, its look inferred].
 */
export function CommunityColumn({ view }: { view: CommunityView }) {
  return (
    <Column community={view.community}>
      <Actions view={view} />
    </Column>
  );
}

/** The same column for someone not signed in (out/2008): whatever they open asks to sign in. */
export async function PublicCommunityColumn({ community }: { community: Community }) {
  const t = await getTranslations('CommunityColumn');
  return (
    <Column community={community}>
      <Row href={reportLink('community', community.id)} icon={reportIcon}>
        {t('report')}
      </Row>
    </Column>
  );
}

type ColumnProps = { community: Community; children: ReactNode };

async function Column({ community, children }: ColumnProps) {
  const t = await getTranslations('CommunityColumn');
  const { id, sections } = community;
  const shown = (mode: SectionMode | undefined) => mode !== SectionMode.SECTION_MODE_OFF;

  return (
    <Frame>
      <div className={styles.info}>
        <a className={styles.photo} href={communityLink(id)}>
          <CommunityPhoto community={community} size="large" />
        </a>
        <a className={styles.name} href={communityLink(id)}>
          {community.name}
        </a>
        <span>({t('members', { count: community.memberCount })})</span>
      </div>
      <ul className={styles.links}>
        {shown(sections?.forum) && (
          <Row href={forumLink(id)} icon={forumIcon}>
            {t('forum')}
          </Row>
        )}
        {shown(sections?.polls) && (
          <Row href={pollsLink(id)} icon={pollsIcon}>
            {t('polls')}
          </Row>
        )}
        {shown(sections?.events) && (
          <Row href={eventsLink(id)} icon={eventsIcon}>
            {t('events')}
          </Row>
        )}
        <Row href={membersLink(id)} icon={membersIcon}>
          {t('membersLink')}
        </Row>
      </ul>
      <ul className={styles.links}>{children}</ul>
      {community.news && <News community={community} />}
    </Frame>
  );
}

async function Actions({ view }: { view: CommunityView }) {
  const t = await getTranslations('CommunityColumn');
  const { community, standing, waitingRequests, offered } = view;
  const id = community.id;
  const items: ReactNode[] = [];

  if (isOwner(standing)) {
    items.push(
      <Row key="edit" href={editCommunityLink(id)}>
        {t('edit')}
      </Row>,
    );
  }
  if (isModerator(standing) && waitingRequests > 0) {
    items.push(
      <Row key="requests" href={requestsLink(id)}>
        <b>{t('requests', { count: waitingRequests })}</b>
      </Row>,
    );
  }
  if (isMember(standing)) {
    items.push(
      <Row key="invite" href={inviteLink(id)}>
        {t('invite')}
      </Row>,
    );
  }
  if (messagesMembers(view)) {
    items.push(
      <Row key="message" href={writeMessageLink({ cmm: id })}>
        {t('messageMembers')}
      </Row>,
    );
  }
  if (offered) {
    items.push(
      <Row key="offered" href={transfersLink}>
        <b>{t('offered')}</b>
      </Row>,
    );
  }
  if (isMember(standing) && community.ownerId === undefined) {
    items.push(
      <li key="claim">
        <form action={claimOwnership}>
          <input type="hidden" name="cmm" value={id} />
          <LinkButton>{t('claim')}</LinkButton>
        </form>
      </li>,
    );
  }
  switch (standing) {
    case Standing.STANDING_OUTSIDE:
      items.push(
        <li key="join">
          <form action={join}>
            <input type="hidden" name="cmm" value={id} />
            <LinkButton>{t('join')}</LinkButton>
          </form>
        </li>,
      );
      break;
    case Standing.STANDING_REQUESTED:
      items.push(
        <li key="requested" className={styles.waiting}>
          {t('requested')}
        </li>,
      );
      break;
    case Standing.STANDING_BANNED:
      items.push(
        <li key="banned" className={styles.waiting}>
          {t('banned')}
        </li>,
      );
      break;
    case Standing.STANDING_MEMBER:
    case Standing.STANDING_MODERATOR:
    case Standing.STANDING_CO_OWNER:
      items.push(
        <li key="leave">
          <form action={leave}>
            <input type="hidden" name="cmm" value={id} />
            <LinkButton>{t('leave')}</LinkButton>
          </form>
        </li>,
      );
      break;
    default:
      break;
  }
  // Even a member reports what the owner wrote there; the owner has the edit page.
  if (standing !== Standing.STANDING_OWNER) {
    items.push(
      <Row key="report" href={reportLink('community', id)} icon={reportIcon}>
        {t('report')}
      </Row>,
    );
  }
  return items;
}

/**
 * "ver notícias" (dez/2007): Google News in the reader's language, about any of the owner's
 * keywords ("notícias personalizadas", Help 75668) or, without them, the community's name.
 */
async function News({ community }: { community: Community }) {
  const t = await getTranslations('CommunityColumn');
  const locale = await getLocale();
  const [language, region = language === 'pt' ? 'BR' : 'US'] = locale.split('-');
  const keywords = community.newsKeywords
    .split(',')
    .map((word) => word.replaceAll('"', '').trim())
    .filter(Boolean);
  const query = new URLSearchParams({
    q: keywords.length ? keywords.map((word) => `"${word}"`).join(' OR ') : community.name,
    hl: locale,
    gl: region,
    ceid: `${region}:${language}`,
  });
  return (
    <p className={styles.news}>
      <a href={`https://news.google.com/search?${query}`} target="_blank" rel="noopener noreferrer">
        {t('news')}
      </a>
    </p>
  );
}

type RowProps = { href: string; icon?: StaticImageData; children: ReactNode };

function Row({ href, icon, children }: RowProps) {
  return (
    <li className={icon && styles.withIcon}>
      {icon && <Image src={icon} width={16} height={16} alt="" />}
      <a href={href}>{children}</a>
    </li>
  );
}
