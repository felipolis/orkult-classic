import { type GetRelationResponse, PendingRequest, Relation } from '@orkult/contracts/friends';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { AppsMenu } from '@/features/apps/apps-menu.tsx';
import addIcon from '@/features/apps/icons/add.png';
import { NameWithPresence } from '@/features/chat/name-with-presence.tsx';
import { OpenChat } from '@/features/chat/open-chat.tsx';
import { chatPersonOf, onLineAmong } from '@/features/chat/presence.ts';
import { PresenceChoice } from '@/features/chat/presence-choice.tsx';
import eventsIcon from '@/features/communities/icons/events.png';
import { eventsLink } from '@/features/events/links.ts';
import { InviteBox } from '@/features/friends/invite-box.tsx';
import { messagesLink, writeMessageLink } from '@/features/messages/links.ts';
import { unreadMessages } from '@/features/messages/unread.ts';
import { reportLink } from '@/features/moderation/links.ts';
import { photosLink } from '@/features/photos/links.ts';
import { hasQuestions } from '@/features/questions/has-questions.ts';
import { questionsLink } from '@/features/questions/links.ts';
import { scrapsLink } from '@/features/scraps/links.ts';
import { settingsLink } from '@/features/settings/links.ts';
import { spamLink } from '@/features/spam/links.ts';
import { testimonialsLink, writeTestimonialLink } from '@/features/testimonials/links.ts';
import { friendUpdatesLink, updatesLink } from '@/features/updates/links.ts';
import { videosLink } from '@/features/videos/links.ts';
import chatIcon from './icons/chat.png';
import listIcon from './icons/list.png';
import messagesIcon from './icons/messages.png';
import photosIcon from './icons/photos.png';
import profileIcon from './icons/profile.png';
import questionsIcon from './icons/questions.png';
import reportIcon from './icons/report.png';
import scrapsIcon from './icons/scraps.png';
import spamIcon from './icons/spam.png';
import testimonialsIcon from './icons/testimonials.png';
import updatesIcon from './icons/updates.png';
import videosIcon from './icons/videos.png';
import wrenchIcon from './icons/wrench.png';
import { listsLink } from './links.ts';
import { MenuGroup, MenuItem } from './menu-item.tsx';
import { MoreMenu } from './more-menu.tsx';
import { fullName, profileLink } from './names.ts';
import type { FullProfile } from './person.ts';
import styles from './person-column.module.css';
import { PersonPhoto } from './person-photo.tsx';
import { summarize } from './summary.ts';

type PersonColumnProps = {
  /** Whose page it is. */
  owner: FullProfile;
  /** How the person signed in stands with the owner; none when the page is their own. */
  relation?: GetRelationResponse;
};

/**
 * The left column of the pages of a person: the photo, who they are, and what can be done there,
 * in the plain rows and thin lines of the captures of Aug and Dec 2008. On someone else's page,
 * what to do with them comes first (oct/2008).
 */
export async function PersonColumn({ owner, relation }: PersonColumnProps) {
  const { card } = owner;
  const { who, place } = await summarize(owner);
  const stranger = relation && relation.relation !== Relation.RELATION_SELF ? relation : undefined;
  const presence =
    stranger?.relation === Relation.RELATION_FRIEND
      ? (await onLineAmong([card.userId])).get(card.userId)
      : undefined;
  const name = <a href={profileLink(card.userId)}>{fullName(card)}</a>;
  const t = await getTranslations('Chat');

  return (
    <>
      <Frame>
        <div className={styles.info}>
          <a className={styles.photo} href={profileLink(card.userId)}>
            <PersonPhoto card={card} size="large" />
          </a>
          {stranger ? (
            <NameWithPresence presence={presence} line={presence && t(`presence.${presence}`)}>
              {name}
            </NameWithPresence>
          ) : (
            <PresenceChoice name={name} />
          )}
          <p className={styles.about}>
            {who}
            {place && <br />}
            {place}
          </p>
        </div>
        {stranger ? (
          <TheirMenu owner={owner} relation={stranger} chats={presence !== undefined} />
        ) : (
          <OwnMenu userId={card.userId} />
        )}
      </Frame>
      {!stranger && <InviteBox />}
    </>
  );
}

async function OwnMenu({ userId }: { userId: string }) {
  const t = await getTranslations('PersonColumn');
  const unread = await unreadMessages(userId);
  return (
    <>
      <MenuGroup>
        <PageItems
          profile={<a href="/profile/edit">{t('edit')}</a>}
          events={<span className={styles.new}>{t('new')}</span>}
          asks
        />
      </MenuGroup>
      <AppsMenu ownerId={userId} own />
      <MenuGroup>
        <MenuItem icon={listIcon}>
          <a href={listsLink()}>{t('lists')}</a>
        </MenuItem>
        <MenuItem icon={messagesIcon}>
          <a href={messagesLink()}>
            {unread ? t('messagesUnread', { count: unread }) : t('messages')}
          </a>
        </MenuItem>
        <MenuItem icon={updatesIcon}>
          <a href={updatesLink()}>{t('updates')}</a>
        </MenuItem>
        <MenuItem icon={wrenchIcon}>
          <a href={settingsLink()}>{t('settings')}</a>
        </MenuItem>
        <MenuItem icon={spamIcon}>
          <a href={spamLink()}>{t('spam')}</a>
        </MenuItem>
      </MenuGroup>
    </>
  );
}

type PageItemsProps = {
  /** Whose pages; none for one's own. */
  uid?: string;
  /** At the right end of "perfil" and after "eventos", on one's own. */
  profile?: ReactNode;
  events?: ReactNode;
  /** Whether "pergunte aos amigos" shows: always on one's own, on a friend's once they asked. */
  asks: boolean;
};

/** "perfil · recados · fotos · vídeos · depoimentos · eventos · pergunte aos amigos", on every page of a person. */
async function PageItems({ uid, profile, events, asks }: PageItemsProps) {
  const t = await getTranslations('PersonColumn');
  return (
    <>
      <MenuItem icon={profileIcon} aux={profile}>
        <a href={uid ? profileLink(uid) : '/profile'}>{t('profile')}</a>
      </MenuItem>
      <MenuItem icon={scrapsIcon}>
        <a href={scrapsLink(uid)}>{t('scraps')}</a>
      </MenuItem>
      <MenuItem icon={photosIcon}>
        <a href={photosLink(uid)}>{t('photos')}</a>
      </MenuItem>
      <MenuItem icon={videosIcon}>
        <a href={videosLink(uid)}>{t('videos')}</a>
      </MenuItem>
      <MenuItem icon={testimonialsIcon}>
        <a href={testimonialsLink(uid)}>{t('testimonials')}</a>
      </MenuItem>
      <MenuItem icon={eventsIcon}>
        <a href={eventsLink(uid)}>{t('events')}</a>
        {events}
      </MenuItem>
      {asks && (
        <MenuItem icon={questionsIcon}>
          <a href={questionsLink(uid)}>{t('askFriends')}</a>
        </MenuItem>
      )}
    </>
  );
}

type TheirMenuProps = { owner: FullProfile; relation: GetRelationResponse; chats: boolean };

async function TheirMenu({ owner, relation, chats }: TheirMenuProps) {
  const t = await getTranslations('PersonColumn');
  const uid = owner.card.userId;
  const friend = relation.relation === Relation.RELATION_FRIEND;
  const asks = friend && (await hasQuestions(uid));

  return (
    <>
      {/* "chat · write testimonial · report abuse · more »", as a capture of Oct 2008 shows. */}
      <MenuGroup>
        {chats && (
          <MenuItem icon={chatIcon}>
            <OpenChat person={chatPersonOf(owner.card)} label={t('chat')} />
          </MenuItem>
        )}
        {!friend && <Friendship uid={uid} relation={relation} />}
        {!relation.viewerIgnoresOwner && (
          <MenuItem icon={messagesIcon}>
            <a href={writeMessageLink({ uid })}>{t('sendMessage')}</a>
          </MenuItem>
        )}
        {/* Only a friend writes one; one the owner ignores writes too, and Recados keeps it hidden. */}
        {friend && (
          <MenuItem icon={testimonialsIcon}>
            <a href={writeTestimonialLink(uid)}>{t('writeTestimonial')}</a>
          </MenuItem>
        )}
        <MenuItem icon={reportIcon}>
          <a href={reportLink('profile', uid)}>{t('report')}</a>
        </MenuItem>
        <MenuItem>
          <MoreMenu
            uid={uid}
            ignoring={relation.viewerIgnoresOwner}
            bookmarked={relation.bookmarked}
          />
        </MenuItem>
      </MenuGroup>
      <MenuGroup>
        <PageItems uid={uid} asks={asks} />
        {friend && (
          <MenuItem icon={updatesIcon}>
            <a href={friendUpdatesLink(uid)}>{t('updates')}</a>
          </MenuItem>
        )}
      </MenuGroup>
      {!owner.reduced && <AppsMenu ownerId={uid} own={false} />}
    </>
  );
}

/** Asking to be friends, or where that stands. */
async function Friendship({ uid, relation }: { uid: string; relation: GetRelationResponse }) {
  const t = await getTranslations('PersonColumn');
  switch (relation.pending) {
    case PendingRequest.PENDING_REQUEST_FROM_VIEWER:
      return (
        <MenuItem>
          <span className={styles.waiting}>{t('requestSent')}</span>
        </MenuItem>
      );
    case PendingRequest.PENDING_REQUEST_FROM_OWNER:
      return (
        <MenuItem icon={addIcon}>
          <a href="/home">{t('answerRequest')}</a>
        </MenuItem>
      );
    default:
      return relation.viewerIgnoresOwner ? null : (
        <MenuItem icon={addIcon}>
          <a href={`/friends/add?uid=${uid}`}>{t('addFriend')}</a>
        </MenuItem>
      );
  }
}
