import { type GetRelationResponse, PendingRequest, Relation } from '@orkult/contracts/friends';
import { Frame, LinkButton } from '@orkult/ui';
import Image, { type StaticImageData } from 'next/image';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { OpenChat } from '../chat/open-chat.tsx';
import { chatPersonOf, chatsWith } from '../chat/presence.ts';
import { PresenceChoice } from '../chat/presence-choice.tsx';
import eventsIcon from '../communities/icons/events.png';
import { CrushMenu, crushMenuOf } from '../crushes/crush-menu.tsx';
import { eventsLink } from '../events/links.ts';
import feedIcon from '../feeds/feed.png';
import { feedLink } from '../feeds/links.ts';
import { messagesLink, writeMessageLink } from '../messages/links.ts';
import { unreadMessages } from '../messages/unread.ts';
import { reportLink } from '../moderation/links.ts';
import { photosLink } from '../photos/links.ts';
import { scrapsLink } from '../scraps/links.ts';
import { settingsLink } from '../settings/links.ts';
import { testimonialsLink, writeTestimonialLink } from '../testimonials/links.ts';
import { updatesLink } from '../updates/links.ts';
import { videosLink } from '../videos/links.ts';
import { ignore, stopIgnoring } from './actions.ts';
import listIcon from './icons/list.png';
import messagesIcon from './icons/messages.png';
import photosIcon from './icons/photos.png';
import profileIcon from './icons/profile.png';
import scrapsIcon from './icons/scraps.png';
import testimonialsIcon from './icons/testimonials.png';
import updatesIcon from './icons/updates.png';
import videosIcon from './icons/videos.png';
import wrenchIcon from './icons/wrench.png';
import { InviteBox } from './invite-box.tsx';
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
 * The left column of the pages of a person: the photo, who they are, and what can be done there.
 * Only what is built is in it; fotos, vídeos and the rest come with their stages.
 */
export async function PersonColumn({ owner, relation }: PersonColumnProps) {
  const t = await getTranslations('PersonColumn');
  const { card } = owner;
  const { who, place } = await summarize(owner);
  const own = !relation || relation.relation === Relation.RELATION_SELF;
  const unread = own ? await unreadMessages(card.userId) : undefined;

  return (
    <>
      <Frame>
        <div className={styles.info}>
          <a className={styles.photo} href={profileLink(card.userId)}>
            <PersonPhoto card={card} size="large" />
          </a>
          <a href={profileLink(card.userId)}>{fullName(card)}</a>
          {own && <PresenceChoice />}
          <p className={styles.about}>
            {who}
            {place && <br />}
            {place}
          </p>
        </div>
        <ul className={styles.buttons}>
          <Item icon={profileIcon} aux={own && <a href="/profile/edit">{t('edit')}</a>}>
            <a href={profileLink(card.userId)}>{t('profile')}</a>
          </Item>
          <Item icon={scrapsIcon}>
            <a href={scrapsLink(own ? undefined : card.userId)}>{t('scraps')}</a>
          </Item>
          <Item icon={photosIcon}>
            <a href={photosLink(own ? undefined : card.userId)}>{t('photos')}</a>
          </Item>
          <Item icon={videosIcon}>
            <a href={videosLink(own ? undefined : card.userId)}>{t('videos')}</a>
          </Item>
          <Item icon={testimonialsIcon}>
            <a href={testimonialsLink(own ? undefined : card.userId)}>{t('testimonials')}</a>
          </Item>
          <Item icon={eventsIcon}>
            <a href={eventsLink(own ? undefined : card.userId)}>{t('events')}</a>
          </Item>
          {own ? (
            <>
              <Item icon={messagesIcon}>
                <a href={messagesLink()}>
                  {unread ? t('messagesUnread', { count: unread }) : t('messages')}
                </a>
              </Item>
              <Item icon={updatesIcon}>
                <a href={updatesLink()}>{t('updates')}</a>
              </Item>
              <Item icon={wrenchIcon}>
                <a href={settingsLink()}>{t('settings')}</a>
              </Item>
              <Item icon={listIcon}>
                <a href="/lists">{t('lists')}</a>
              </Item>
            </>
          ) : (
            <OtherActions owner={owner} relation={relation} />
          )}
          {/* Each feed is a button of its own, as in 2007 and the Help of 2008. */}
          {owner.feeds.map((feed) => (
            <Item key={feed.id} icon={feedIcon}>
              <a className={styles.feed} href={feedLink(card.userId, feed.id)} title={feed.title}>
                {feed.title}
              </a>
            </Item>
          ))}
          {own && (
            <Item icon={owner.feeds.length === 0 ? feedIcon : undefined}>
              <a href="/feeds">{t('editFeeds')}</a>
            </Item>
          )}
        </ul>
      </Frame>
      {own && <InviteBox />}
    </>
  );
}

type OtherActionsProps = { owner: FullProfile; relation: GetRelationResponse };

async function OtherActions({ owner, relation }: OtherActionsProps) {
  const t = await getTranslations('PersonColumn');
  const uid = owner.card.userId;
  const friendship = (() => {
    if (relation.relation === Relation.RELATION_FRIEND) return undefined;
    switch (relation.pending) {
      case PendingRequest.PENDING_REQUEST_FROM_VIEWER:
        return <span className={styles.waiting}>{t('requestSent')}</span>;
      case PendingRequest.PENDING_REQUEST_FROM_OWNER:
        return <a href="/home">{t('answerRequest')}</a>;
      default:
        return relation.viewerIgnoresOwner ? undefined : (
          <a href={`/friends/add?uid=${uid}`}>{t('addFriend')}</a>
        );
    }
  })();

  // Only a friend writes one; one the owner ignores writes too, and Recados keeps it hidden.
  const writes = relation.relation === Relation.RELATION_FRIEND;
  const [lists, chats] = await Promise.all([crushMenuOf(uid), writes ? chatsWith(uid) : false]);

  return (
    <>
      {chats && (
        <Item>
          <OpenChat person={chatPersonOf(owner.card)} label={t('chat')} />
        </Item>
      )}
      {friendship && <Item>{friendship}</Item>}
      {!relation.viewerIgnoresOwner && (
        <Item>
          <a href={writeMessageLink({ uid })}>{t('sendMessage')}</a>
        </Item>
      )}
      {writes && (
        <Item>
          <a href={writeTestimonialLink(uid)}>{t('writeTestimonial')}</a>
        </Item>
      )}
      {/* "chat · write testimonial · report abuse · more »", as a capture of Oct 2008 shows. */}
      <Item>
        <a href={reportLink('profile', uid)}>{t('report')}</a>
      </Item>
      {lists && (
        <Item>
          <CrushMenu uid={uid} {...lists} />
        </Item>
      )}
      <Item>
        <form action={relation.viewerIgnoresOwner ? stopIgnoring : ignore}>
          <input type="hidden" name="uid" value={uid} />
          <input type="hidden" name="back" value="profile" />
          <LinkButton>{t(relation.viewerIgnoresOwner ? 'stopIgnoring' : 'ignore')}</LinkButton>
        </form>
      </Item>
    </>
  );
}

type ItemProps = { icon?: StaticImageData; aux?: ReactNode; children: ReactNode };

/** A light blue row of the menu, with its icon and, at the right end, a link such as "editar". */
function Item({ icon, aux, children }: ItemProps) {
  return (
    <li className={styles.button}>
      {icon ? (
        <Image src={icon} width={16} height={16} alt="" />
      ) : (
        <span className={styles.noIcon} />
      )}
      {children}
      {aux && <span className={styles.aux}>{aux}</span>}
    </li>
  );
}
