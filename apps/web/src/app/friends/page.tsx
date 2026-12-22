import { FRIENDS_PER_PAGE } from '@orkult/contracts/people-rules';
import type { Card, Given } from '@orkult/contracts/profiles';
import { Frame, LinkButton, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../page/page-layout.tsx';
import { removeFriend, setFriendGroups } from '../../people/actions.ts';
import { groupName } from '../../people/group-name.ts';
import { GroupsBox } from '../../people/groups-box.tsx';
import { fullName, profileLink } from '../../people/names.ts';
import { pageOwner } from '../../people/owner.ts';
import { cardsOf, relationBetween } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { PersonPhoto } from '../../people/person-photo.tsx';
import { Rating } from '../../profile/rating.tsx';
import { unlessInvalid } from '../../server/connect.ts';
import { friends } from '../../server/friends.ts';
import { profiles } from '../../server/profiles.ts';
import styles from './friends.module.css';

type FriendsPageProps = {
  searchParams: Promise<{ uid?: string; page?: string; group?: string; edit?: string }>;
};

export async function generateMetadata({ searchParams }: FriendsPageProps): Promise<Metadata> {
  const t = await getTranslations('Friends');
  const page = await pageOwner((await searchParams).uid);
  return {
    title: page?.own === false ? t('theirsTitle', { name: fullName(page.owner.card) }) : t('mine'),
  };
}

/** Every friend, 20 a page in alphabetical order; one's own can be put in groups or removed. */
export default async function FriendsPage({ searchParams }: FriendsPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Friends');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const number = Math.max(1, Math.min(1_000, Math.trunc(Number(params.page)) || 1));
  const groupId = own ? params.group : undefined;

  const [list, relation, { groups }] = await Promise.all([
    // A group id that cannot be one: the address is wrong.
    unlessInvalid(friends().listFriends({ ownerId, viewerId, page: number, groupId }), undefined),
    own ? undefined : relationBetween(viewerId, ownerId),
    own ? friends().listGroups({ ownerId }) : { groups: [] },
  ]);
  if (!list) notFound();
  // Fans and karma are given on one's own list only, as in 2008.
  const [cards, given] = await Promise.all([
    cardsOf(list.userIds),
    own && list.userIds.length > 0
      ? profiles().getGiven({ raterId: viewerId, userIds: list.userIds })
      : { given: [] },
  ]);
  const givenTo = new Map(given.given.map((each) => [each.userId, each]));
  const mutual = new Set(list.mutualIds);
  const tGroups = await getTranslations('Groups');
  const group = groups.find((each) => each.groupId === groupId);
  const title = own ? t('mine') : t('theirs', { name: owner.card.firstName });
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      {own ? t('mine') : <a href={profileLink(ownerId)}>{fullName(owner.card)}</a>}
      {group && <> &gt; {groupName(tGroups, group)}</>}
    </>
  );
  const pages = Math.max(1, Math.ceil(list.total / FRIENDS_PER_PAGE));
  const link = (to: number) => {
    const query = new URLSearchParams({
      ...(own ? {} : { uid: ownerId }),
      ...(groupId ? { group: groupId } : {}),
      page: String(to),
    });
    return `/friends?${query}`;
  };

  return (
    <PageLayout
      signedInAs={person.account.email}
      tab={own ? 'friends' : undefined}
      side={<PersonColumn owner={owner} relation={relation} />}
      end={own && <GroupsBox groups={groups} current={groupId} />}
    >
      <Frame
        title={
          <>
            {title} <span className={styles.count}>({list.total})</span>
          </>
        }
        heading="h1"
        trail={trail}
      >
        {list.total > 0 && (
          <nav className={styles.pages}>
            {number > 1 && <a href={link(number - 1)}>&lt; {t('previous')}</a>}
            <span>
              {t('showing', {
                first: (number - 1) * FRIENDS_PER_PAGE + 1,
                last: Math.min(number * FRIENDS_PER_PAGE, list.total),
                total: list.total,
              })}
            </span>
            {number < pages && <a href={link(number + 1)}>{t('next')} &gt;</a>}
          </nav>
        )}
        {cards.length === 0 ? (
          <p className={styles.empty}>{t(own ? 'noneMine' : 'noneTheirs')}</p>
        ) : (
          <ul className={styles.list}>
            {cards.map((card) => (
              <Friend
                key={card.userId}
                card={card}
                mutual={mutual.has(card.userId)}
                given={givenTo.get(card.userId)}
                editing={own && params.edit === card.userId}
                ownerId={own ? ownerId : undefined}
                page={number}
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
};

async function Friend({ card, mutual, given, editing, ownerId, page }: FriendProps) {
  const t = await getTranslations('Friends');
  return (
    <li id={card.userId} className={styles.friend}>
      <a href={profileLink(card.userId)}>
        <PersonPhoto card={card} size="small" />
      </a>
      <div className={styles.name}>
        <a href={profileLink(card.userId)}>{fullName(card)}</a>
        {mutual && <span className={styles.mutual}>{t('mutual')}</span>}
        {given && <Rating given={given} name={card.firstName} />}
      </div>
      {ownerId && !editing && (
        <a
          className={styles.edit}
          href={`/friends?page=${page}&edit=${card.userId}#${card.userId}`}
        >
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
          <a href={`/friends?page=${page}#${card.userId}`}>{t('cancel')}</a>
        </div>
      </form>
      <form action={removeFriend} className={styles.remove}>
        <input type="hidden" name="uid" value={card.userId} />
        <LinkButton>{t('remove', { name: card.firstName })}</LinkButton>
      </form>
    </div>
  );
}
