import { FRIENDS_PER_PAGE } from '@orkult/contracts/people-rules';
import type { Card, Given } from '@orkult/contracts/profiles';
import { Frame, LinkButton, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { removeFriend, setFriendGroups } from '@/features/friends/actions.ts';
import { BulkGroups } from '@/features/friends/bulk-groups.tsx';
import { FriendsTabs } from '@/features/friends/friends-tabs.tsx';
import { groupName } from '@/features/friends/group-name.ts';
import { GroupsBox } from '@/features/friends/groups-box.tsx';
import { friendsLink } from '@/features/people/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { cardsOf, relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { Rating } from '@/features/profile/rating.tsx';
import { unlessInvalid } from '@/server/connect.ts';
import { friends } from '@/server/friends.ts';
import { profiles } from '@/server/profiles.ts';
import styles from './friends.module.css';

/** The form the box beside each friend belongs to. */
const BULK = 'bulk-groups';

type FriendsPageProps = {
  searchParams: Promise<{
    uid?: string;
    page?: string;
    group?: string;
    mutual?: string;
    edit?: string;
    added?: string;
  }>;
};

export async function generateMetadata({ searchParams }: FriendsPageProps): Promise<Metadata> {
  const t = await getTranslations('Friends');
  const page = await pageOwner((await searchParams).uid);
  return {
    title: page?.own === false ? t('theirsTitle', { name: fullName(page.owner.card) }) : t('mine'),
  };
}

/**
 * Every friend, 20 a page in alphabetical order; one's own can be put in groups or removed. Of
 * someone else's, all or only the ones in common with whoever looks.
 */
export default async function FriendsPage({ searchParams }: FriendsPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Friends');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const number = pageOf(params.page);
  const groupId = own ? params.group : undefined;

  const [list, relation, { groups }] = await Promise.all([
    // A group id that cannot be one: the address is wrong.
    unlessInvalid(friends().listFriends({ ownerId, viewerId, page: number, groupId }), undefined),
    own ? undefined : relationBetween(viewerId, ownerId),
    own ? friends().listGroups({ ownerId }) : { groups: [] },
  ]);
  if (!list) notFound();
  const onlyMutual = !own && params.mutual !== undefined;
  const total = onlyMutual ? list.mutualIds.length : list.total;
  const first = (number - 1) * FRIENDS_PER_PAGE;
  const shownIds = owner.reduced
    ? []
    : onlyMutual
      ? list.mutualIds.slice(first, first + FRIENDS_PER_PAGE)
      : list.userIds;
  // Fans and karma are given on one's own list only, as in 2008.
  const [cards, given] = await Promise.all([
    cardsOf(shownIds),
    own && shownIds.length > 0
      ? profiles().getGiven({ raterId: viewerId, userIds: shownIds })
      : { given: [] },
  ]);
  const givenTo = new Map(given.given.map((each) => [each.userId, each]));
  const mutual = new Set(list.mutualIds);
  const tGroups = await getTranslations('Groups');
  const group = groups.find((each) => each.groupId === groupId);
  const added = groups.find((each) => each.groupId === params.added);
  const title = own
    ? t('mine')
    : t(onlyMutual ? 'inCommon' : 'theirs', { name: owner.card.firstName });
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      {own ? t('mine') : <a href={profileLink(ownerId)}>{fullName(owner.card)}</a>}
      {group && <> &gt; {groupName(tGroups, group)}</>}
    </>
  );
  const link = (to: number) =>
    friendsLink({ uid: own ? undefined : ownerId, group: groupId, mutual: onlyMutual, page: to });

  return (
    <PageLayout
      signedInAs={person.account}
      tab={own ? 'friends' : undefined}
      side={<PersonColumn owner={owner} relation={relation} />}
      end={own && <GroupsBox groups={groups} current={groupId} />}
    >
      <Frame
        title={
          <>
            {title} {!owner.reduced && <span className={styles.count}>({total})</span>}
          </>
        }
        heading="h1"
        trail={trail}
      >
        {own && <FriendsTabs current="list" />}
        {added && (
          <p role="status" className={styles.added}>
            {t('added', { group: groupName(tGroups, added) })}
          </p>
        )}
        {!owner.reduced && (
          <PageNav page={number} total={total} perPage={FRIENDS_PER_PAGE} link={link} />
        )}
        {own && cards.length > 0 && (
          <BulkGroups
            id={BULK}
            groups={groups.map((each) => ({
              groupId: each.groupId,
              name: groupName(tGroups, each),
            }))}
            page={number}
            group={groupId}
          />
        )}
        {cards.length === 0 ? (
          <p className={styles.empty}>
            {owner.reduced
              ? t('hidden', { name: owner.card.firstName })
              : t(own ? 'noneMine' : 'noneTheirs')}
          </p>
        ) : (
          <ul className={styles.list}>
            {cards.map((card) => (
              <Friend
                key={card.userId}
                card={card}
                mutual={!onlyMutual && mutual.has(card.userId)}
                given={givenTo.get(card.userId)}
                editing={own && params.edit === card.userId}
                ownerId={own ? ownerId : undefined}
                page={number}
                group={groupId}
              />
            ))}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}

type FriendProps = {
  card: Card;
  mutual: boolean;
  /** What the viewer gave this friend: only on their own list. */
  given: Given | undefined;
  editing: boolean;
  /** Only on one's own list: the friend can be edited. */
  ownerId: string | undefined;
  page: number;
  group: string | undefined;
};

async function Friend({ card, mutual, given, editing, ownerId, page, group }: FriendProps) {
  const t = await getTranslations('Friends');
  return (
    <li id={card.userId} className={ownerId ? styles.ownFriend : styles.friend}>
      {ownerId && (
        <input
          type="checkbox"
          form={BULK}
          name="friend"
          value={card.userId}
          aria-label={t('choose', { name: fullName(card) })}
        />
      )}
      <a href={profileLink(card.userId)}>
        <PersonPhoto card={card} size="small" />
      </a>
      <div className={styles.name}>
        <a href={profileLink(card.userId)}>{fullName(card)}</a>
        {mutual && <span className={styles.mutual}>{t('mutual')}</span>}
        {given && <Rating given={given} name={card.firstName} />}
      </div>
      {ownerId && !editing && (
        <a className={styles.edit} href={friendsLink({ group, page, edit: card.userId })}>
          {t('edit')}
        </a>
      )}
      {ownerId && editing && <EditFriend ownerId={ownerId} card={card} page={page} />}
    </li>
  );
}

/** "editar": the groups to put this friend in, and the way to end the friendship. */
async function EditFriend({ ownerId, card, page }: { ownerId: string; card: Card; page: number }) {
  const t = await getTranslations('Friends');
  const tGroups = await getTranslations('Groups');
  const { groups } = await friends().listGroups({ ownerId, friendId: card.userId });
  return (
    <div className={styles.editor}>
      <form action={setFriendGroups}>
        <input type="hidden" name="uid" value={card.userId} />
        <input type="hidden" name="page" value={page} />
        <fieldset className={styles.groups}>
          <legend>{t('groupsOf', { name: card.firstName })}</legend>
          {groups.map((group) => (
            <label key={group.groupId}>
              <input
                type="checkbox"
                name="group"
                value={group.groupId}
                defaultChecked={group.hasFriend}
              />
              {groupName(tGroups, group)}
            </label>
          ))}
        </fieldset>
        <div className={styles.editorButtons}>
          <SmallButton>{t('update')}</SmallButton>
          <a href={friendsLink({ page })}>{t('cancel')}</a>
        </div>
      </form>
      <form action={removeFriend} className={styles.remove}>
        <input type="hidden" name="uid" value={card.userId} />
        <LinkButton>{t('remove', { name: card.firstName })}</LinkButton>
      </form>
    </div>
  );
}
