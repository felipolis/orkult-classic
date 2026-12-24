import { type Community, SectionMode } from '@orkult/contracts/communities';
import { EVENTS_ON_PAGE, POLLS_ON_PAGE, TOPICS_ON_PAGE } from '@orkult/contracts/community-rules';
import type { Card } from '@orkult/contracts/profiles';
import { Frame, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getNow, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { PageLayout } from '@/components/page-layout.tsx';
import { getAccount } from '@/features/account/session.ts';
import {
  type CommunityView,
  communityView,
  isMember,
  publicCommunity,
} from '@/features/communities/community.ts';
import {
  CommunityColumn,
  PublicCommunityColumn,
} from '@/features/communities/community-column.tsx';
import { communityLabels } from '@/features/communities/community-labels.ts';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { EventList } from '@/features/communities/events/event-list.tsx';
import { TopicTable } from '@/features/communities/forum/topic-table.tsx';
import {
  communitiesLink,
  eventsLink,
  forumLink,
  newEventLink,
  newPollLink,
  newTopicLink,
  pollLink,
  pollsLink,
} from '@/features/communities/links.ts';
import { MembersBox } from '@/features/communities/members/members-box.tsx';
import { PollBallot } from '@/features/communities/polls/poll-ballot.tsx';
import { PollList } from '@/features/communities/polls/poll-list.tsx';
import { RelatedBox } from '@/features/communities/related-box.tsx';
import { hidesUnsafe } from '@/features/moderation/safety-filter.ts';
import { pastWarning, UnsafeWarning, WARNED } from '@/features/moderation/unsafe-warning.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { communities } from '@/server/communities.ts';
import styles from './community.module.css';

type CommunityPageProps = {
  searchParams: Promise<{ cmm?: string; note?: string; [WARNED]?: string }>;
};

export async function generateMetadata({ searchParams }: CommunityPageProps): Promise<Metadata> {
  const { cmm } = await searchParams;
  const community = (await getAccount())
    ? (await communityView(cmm))?.community
    : await publicCommunity(cmm);
  return { title: community?.name ?? (await getTranslations('NotFound'))('title') };
}

/**
 * A community (out/2008): its name, "Início > Comunidades > Atividades > Stand UP", the table
 * with its description, and the sections its owner left on the page. Content for members only is
 * hidden from the others, who still see the description.
 */
export default async function CommunityPage({ searchParams }: CommunityPageProps) {
  const params = await searchParams;
  const { cmm, note } = params;
  const view = (await getAccount()) ? await communityView(cmm) : undefined;
  const community = view ? view.community : await publicCommunity(cmm);
  if (!community) notFound();
  const { unsafe, ownerId } = community;
  if (params[WARNED] !== '1' && (await hidesUnsafe(unsafe, ownerId))) {
    const onward = pastWarning('/community', { cmm });
    return <UnsafeWarning kind="community" viewer={view?.person} onward={onward} />;
  }
  const t = await getTranslations('Community');
  const labels = await communityLabels();
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={communitiesLink()}>{t('communities')}</a> &gt;{' '}
      {labels.category(community.category)} &gt; {community.name}
    </>
  );
  // Someone not signed in reads what the community says of itself, and no name of anyone in it.
  if (!view) {
    return (
      <PageLayout side={<PublicCommunityColumn community={community} />}>
        <Frame title={community.name} heading="h1" large trail={trail}>
          <Description community={community} />
        </Frame>
      </PageLayout>
    );
  }
  const { person } = view;

  return (
    <PageLayout
      signedInAs={person.account}
      side={<CommunityColumn view={view} />}
      end={
        <>
          <MembersBox communityId={community.id} />
          <RelatedBox view={view} />
        </>
      }
    >
      <Frame title={community.name} heading="h1" large trail={trail}>
        <CommunityNote note={note} />
        <Description community={community} people={await namesOf(community)} />
      </Frame>
      {view.seesContent ? (
        <Sections view={view} />
      ) : (
        <Frame>
          <p className={styles.closed}>{t('membersOnly')}</p>
        </Frame>
      )}
    </PageLayout>
  );
}

type Names = { owner?: ReactNode; coOwners: ReactNode[]; moderators: ReactNode[] };

/** The owner, the co-owners and the moderators, each linked to their profile. */
async function namesOf({ ownerId, coOwnerIds, moderatorIds }: Community): Promise<Names> {
  const cards = await cardsOf([...(ownerId ? [ownerId] : []), ...coOwnerIds, ...moderatorIds]);
  const link = (card: Card) => (
    <a key={card.userId} href={profileLink(card.userId)}>
      {fullName(card)}
    </a>
  );
  const owner = cards.find(({ userId }) => userId === ownerId);
  const among = (ids: string[]) => cards.filter(({ userId }) => ids.includes(userId)).map(link);
  return {
    owner: owner && link(owner),
    coOwners: among(coOwnerIds),
    moderators: among(moderatorIds),
  };
}

async function Description({ community, people }: { community: Community; people?: Names }) {
  const t = await getTranslations('Community');
  const labels = await communityLabels();
  const format = await getFormatter();
  const several = (label: string, names: ReactNode[] = []): [string, ReactNode][] =>
    names.length ? [[label, names.map((name, index) => [index > 0 && ', ', name])]] : [];
  const rows: [string, ReactNode][] = [
    // biome-ignore lint/correctness/useJsxKeyInIterable: a pair, not a list of elements.
    [t('description'), <span className={styles.text}>{community.description}</span>],
    [t('category'), labels.category(community.category)],
    ...(people ? [[t('owner'), people.owner ?? t('noOwner')] as [string, ReactNode]] : []),
    ...several(t('coOwners'), people?.coOwners),
    ...several(t('moderators'), people?.moderators),
    [t('access'), labels.access(community)],
    [t('content'), labels.content(community)],
    [t('language'), labels.language(community.language)],
    [t('place'), labels.country(community.country)],
    [t('created'), format.dateTime(community.createdAt, { dateStyle: 'long' })],
    [t('members'), format.number(community.memberCount)],
  ];

  return (
    <dl className={styles.description}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}:</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Fórum, eventos and enquetes, each unless the owner left it only in the column or turned it off. */
async function Sections({ view }: { view: CommunityView }) {
  const t = await getTranslations('Community');
  const { community, person, standing } = view;
  const id = community.id;
  const viewerId = person.account.userId;
  const member = isMember(standing);
  const onPage = (mode: SectionMode | undefined) => mode === SectionMode.SECTION_MODE_SHOWN;
  const list = { communityId: id, viewerId, page: 1 };
  const [topics, events, polls] = await Promise.all([
    onPage(community.sections?.forum)
      ? communities().listTopics({ ...list, limit: TOPICS_ON_PAGE })
      : undefined,
    onPage(community.sections?.events)
      ? communities().listEvents({ ...list, limit: EVENTS_ON_PAGE })
      : undefined,
    onPage(community.sections?.polls)
      ? communities().listPolls({ ...list, limit: POLLS_ON_PAGE })
      : undefined,
  ]);

  // The newest poll still open is voted on right here (Help 60498, 2008).
  const now = (await getNow()).getTime();
  const active =
    polls?.outcome?.$case === 'polls'
      ? polls.outcome.value.polls.find(
          (poll) =>
            poll.voted.length === 0 &&
            (poll.endsAt === undefined || poll.endsAt > now) &&
            (member || poll.openToAll),
        )
      : undefined;

  return (
    <>
      {topics?.outcome?.$case === 'topics' && (
        <Frame
          title={t('forum')}
          footer={
            <>
              <a href={forumLink(id)}>{t('allTopics')}</a>
              {member && <SmallButtonLink href={newTopicLink(id)}>{t('newTopic')}</SmallButtonLink>}
            </>
          }
        >
          {topics.outcome.value.topics.length === 0 ? (
            <p className={styles.empty}>{t('noTopics')}</p>
          ) : (
            <TopicTable topics={topics.outcome.value.topics} />
          )}
        </Frame>
      )}
      {events?.outcome?.$case === 'events' && (
        <Frame
          title={t('events')}
          footer={
            <>
              <a href={eventsLink(id)}>{t('allEvents')}</a>
              {member && <SmallButtonLink href={newEventLink(id)}>{t('newEvent')}</SmallButtonLink>}
            </>
          }
        >
          {events.outcome.value.events.length === 0 ? (
            <p className={styles.empty}>{t('noEvents')}</p>
          ) : (
            <EventList events={events.outcome.value.events} view={view} />
          )}
        </Frame>
      )}
      {polls?.outcome?.$case === 'polls' && (
        <Frame
          title={t('polls')}
          footer={
            <>
              <a href={pollsLink(id)}>{t('allPolls')}</a>
              {member && <SmallButtonLink href={newPollLink(id)}>{t('newPoll')}</SmallButtonLink>}
            </>
          }
        >
          {polls.outcome.value.polls.length === 0 ? (
            <p className={styles.empty}>{t('noPolls')}</p>
          ) : (
            <>
              {active && (
                <>
                  <p className={styles.poll}>
                    <a href={pollLink(active.id)}>{active.question}</a>
                  </p>
                  <PollBallot poll={active} />
                </>
              )}
              <PollList polls={polls.outcome.value.polls.filter((poll) => poll !== active)} />
            </>
          )}
        </Frame>
      )}
    </>
  );
}
