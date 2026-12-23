import { Audience, type Profile } from '@orkult/contracts/profiles';
import { Frame, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { Fragment } from 'react';
import { PageLayout } from '@/components/page-layout.tsx';
import { CommunitiesBox } from '@/features/communities/communities-box.tsx';
import { feedLink } from '@/features/feeds/links.ts';
import { FriendsBox } from '@/features/friends/friends-box.tsx';
import { MutualFriendsBox } from '@/features/friends/mutual-friends-box.tsx';
import { hidesUnsafe } from '@/features/moderation/safety-filter.ts';
import { pastWarning, UnsafeWarning, WARNED } from '@/features/moderation/unsafe-warning.tsx';
import { fullName } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { friendsBoxOf, relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { placeOf, relationshipLabel } from '@/features/people/summary.ts';
import { mediaSummaryOf } from '@/features/photos/summary.ts';
import { profileBoxes } from '@/features/profile/boxes-of.tsx';
import { Counters } from '@/features/profile/counters.tsx';
import { getChoices } from '@/features/profile/fields/choices.ts';
import {
  FieldTable,
  FullProfile,
  generalRows,
  type Row,
} from '@/features/profile/fields/field-sections.tsx';
import { ProfileBoxes } from '@/features/profile/profile-boxes.tsx';
import { SeenAs } from '@/features/profile/seen-as.tsx';
import { StatusLine } from '@/features/profile/status-line.tsx';
import { countScraps } from '@/features/scraps/count.ts';
import { profiles } from '@/server/profiles.ts';
import styles from './profile.module.css';

type ProfilePageProps = {
  searchParams: Promise<{
    uid?: string;
    seenAs?: string;
    status?: string;
    full?: string;
    [WARNED]?: string;
  }>;
};

export async function generateMetadata({ searchParams }: ProfilePageProps): Promise<Metadata> {
  const { uid, seenAs } = await searchParams;
  const page = await pageOwner(uid, seenAs);
  return {
    title: page ? fullName(page.owner.card) : (await getTranslations('NotFound'))('title'),
  };
}

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const params = await searchParams;
  const { uid, seenAs: asked, status, full } = params;
  const page = await pageOwner(uid, asked);
  if (!page) notFound();
  const { person, owner: profile, own, seenAs } = page;
  if (params[WARNED] !== '1' && (await hidesUnsafe(profile.card.unsafe, profile.card.userId))) {
    const onward = pastWarning('/profile', { uid, seenAs: asked, full });
    return <UnsafeWarning kind="profile" viewer={person} onward={onward} />;
  }
  const t = await getTranslations('Profile');
  const ownerId = profile.card.userId;
  const viewerId = person.account.userId;
  const [relation, box, choices, scrapCount, mediaSummary] = await Promise.all([
    own ? undefined : relationBetween(viewerId, ownerId),
    friendsBoxOf(ownerId),
    getChoices(),
    profile.reduced ? undefined : countScraps(ownerId, viewerId),
    profile.reduced ? undefined : mediaSummaryOf(ownerId, viewerId),
    // A visit counts once the page is drawn for somebody else; a failure only loses the visit.
    own
      ? undefined
      : profiles()
          .recordVisit({ ownerId, visitorId: viewerId })
          .catch(() => undefined),
  ]);
  const boxes = profile.reduced
    ? []
    : await profileBoxes({ profile, viewerId, own, summary: mediaSummary });
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; {own ? t('mine') : fullName(profile.card)}
    </>
  );

  return (
    <PageLayout
      signedInAs={person.account}
      tab={own ? 'profile' : undefined}
      side={<PersonColumn owner={profile} relation={relation} />}
      end={
        // Whoever is kept out of the profile sees neither their friends nor their communities.
        profile.reduced ? undefined : (
          <>
            <FriendsBox ownerId={ownerId} own={own} cards={box.cards} total={box.total} />
            {!own && <MutualFriendsBox viewerId={viewerId} ownerId={ownerId} />}
            <CommunitiesBox ownerId={ownerId} own={own} />
          </>
        )
      }
    >
      <Frame title={fullName(profile.card)} heading="h1" large trail={trail}>
        <StatusLine
          status={profile.status}
          own={own && seenAs === Audience.AUDIENCE_ONLY_ME}
          editing={status === 'edit'}
        />
        {own && (
          <div className={styles.ownBar}>
            <SeenAs current={seenAs} audiences={choices.audiences} />
          </div>
        )}
        {!profile.reduced && (
          <Counters
            ownerId={ownerId}
            scraps={scrapCount}
            media={mediaSummary}
            fans={profile.fans}
            karma={{ shown: profile.karma }}
          />
        )}
        {own && (
          <div className={styles.editBar}>
            <SmallButtonLink href="/profile/edit">{t('edit')}</SmallButtonLink>
          </div>
        )}
        <Fields profile={profile} own={own} edits={own && seenAs === Audience.AUDIENCE_ONLY_ME} />
        {profile.reduced ? (
          <p className={styles.reduced}>{t('reduced', { name: profile.card.firstName })}</p>
        ) : full === undefined ? (
          <p className={styles.more}>
            <a href={fullLink(uid, asked)}>{t('seeAll')}</a>
          </p>
        ) : (
          <FullProfile fields={profile.fields} />
        )}
      </Frame>
      {own && seenAs === Audience.AUDIENCE_ONLY_ME ? (
        <ProfileBoxes boxes={boxes} />
      ) : (
        boxes.map(({ name, node }) => <Fragment key={name}>{node}</Fragment>)
      )}
    </PageLayout>
  );
}

type FieldsProps = {
  profile: Profile;
  own: boolean;
  /** One's own, and not looking through the eyes of others. */
  edits: boolean;
};

/** The table of 2008: only the rows the viewer may see, light and dark in turn. */
async function Fields({ profile, own, edits }: FieldsProps) {
  const t = await getTranslations('Profile');
  const choices = await getTranslations('Choices');
  const locale = await getLocale();
  const birthday =
    profile.birthDay && profile.birthMonth
      ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
          new Date(Date.UTC(2000, profile.birthMonth - 1, profile.birthDay)),
        )
      : undefined;
  const rows: Row[] = [
    { label: t('age'), value: profile.age?.toString() },
    { label: t('birthday'), value: birthday },
    { label: t('place'), value: (await placeOf(profile)) || undefined },
    { label: t('relationship'), value: relationshipLabel(choices, profile.relationship) },
  ].flatMap(({ label, value }) => (value ? [{ label, value }] : []));
  rows.push(...(await generalRows(profile.fields, edits)));
  if (own || profile.feeds.length > 0) {
    rows.push({ label: t('feeds'), value: <Feeds profile={profile} own={own} /> });
  }

  if (rows.length === 0) return <p className={styles.nothing}>{t('nothingShown')}</p>;
  return <FieldTable rows={rows} />;
}

/** The sites whose news the profile shows: out of the left column in 2008, so linked from here. */
async function Feeds({ profile, own }: { profile: Profile; own: boolean }) {
  const t = await getTranslations('Profile');
  const { feeds } = profile;
  const ownerId = profile.card?.userId ?? '';
  return (
    <ul className={styles.feeds}>
      {feeds.map((feed) => (
        <li key={feed.id}>
          <a href={feedLink(ownerId, feed.id)}>{feed.title}</a>
        </li>
      ))}
      {own && (
        <li>
          <a href="/feeds">{t(feeds.length > 0 ? 'editFeeds' : 'addFeeds')}</a>
        </li>
      )}
    </ul>
  );
}

/** The same profile, seen the same way, whole. */
function fullLink(uid: string | undefined, seenAs: string | undefined): string {
  const query = new URLSearchParams({
    ...(uid ? { uid } : {}),
    ...(seenAs ? { seenAs } : {}),
    full: '1',
  });
  return `/profile?${query}`;
}
