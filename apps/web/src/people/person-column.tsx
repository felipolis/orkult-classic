import { type GetRelationResponse, PendingRequest, Relation } from '@orkult/contracts/friends';
import { Frame, LinkButton } from '@orkult/ui';
import Image, { type StaticImageData } from 'next/image';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { scrapsLink } from '../scraps/links.ts';
import { ignore, stopIgnoring } from './actions.ts';
import listIcon from './icons/list.png';
import profileIcon from './icons/profile.png';
import scrapsIcon from './icons/scraps.png';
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

  return (
    <>
      <Frame>
        <div className={styles.info}>
          <a className={styles.photo} href={profileLink(card.userId)}>
            <PersonPhoto card={card} size="large" />
          </a>
          <a href={profileLink(card.userId)}>{fullName(card)}</a>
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
          {own ? (
            <Item icon={listIcon}>
              <a href="/lists">{t('lists')}</a>
            </Item>
          ) : (
            <OtherActions uid={card.userId} relation={relation} />
          )}
        </ul>
      </Frame>
      {own && <InviteBox />}
    </>
  );
}

async function OtherActions({ uid, relation }: { uid: string; relation: GetRelationResponse }) {
  const t = await getTranslations('PersonColumn');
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

  return (
    <>
      {friendship && <Item>{friendship}</Item>}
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
