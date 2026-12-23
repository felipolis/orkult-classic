import { ContentDenial } from '@orkult/contracts/communities';
import { LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getNow, getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { pageOf } from '@/components/page-nav.tsx';
import { communityView } from '@/features/communities/community.ts';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { DeniedPage } from '@/features/communities/content-denied.tsx';
import { pollsLink } from '@/features/communities/links.ts';
import { ManageIcon } from '@/features/communities/manage-icon.tsx';
import { deletePoll } from '@/features/communities/polls/actions.ts';
import { PollBallot } from '@/features/communities/polls/poll-ballot.tsx';
import { PollComments } from '@/features/communities/polls/poll-comments.tsx';
import { PollImage } from '@/features/communities/polls/poll-image.tsx';
import { ReportThis } from '@/features/communities/report-spam.tsx';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf, requirePerson } from '@/features/people/person.ts';
import { communities } from '@/server/communities.ts';
import { unlessInvalid } from '@/server/connect.ts';
import styles from './poll.module.css';

type PollPageProps = {
  searchParams: Promise<{ pid?: string; page?: string; note?: string }>;
};

async function pollOf(pollId: string | undefined) {
  const person = await requirePerson();
  const { outcome } = await unlessInvalid(
    communities().getPoll({ pollId: pollId ?? '', viewerId: person.account.userId }),
    { outcome: undefined },
  );
  return { person, outcome };
}

export async function generateMetadata({ searchParams }: PollPageProps): Promise<Metadata> {
  const { outcome } = await pollOf((await searchParams).pid);
  return {
    title:
      outcome?.$case === 'poll'
        ? outcome.value.poll?.question
        : (await getTranslations('Polls'))('title'),
  };
}

/**
 * A poll (Help 60492 to 60503, 2008): who may vote and has not chooses; then they see how many
 * chose each option, as bars [inferred: no capture of a poll of 2008], and members comment. It
 * cannot be changed; its author, the owner and moderators delete it.
 */
export default async function PollPage({ searchParams }: PollPageProps) {
  const params = await searchParams;
  const { person, outcome } = await pollOf(params.pid);
  if (
    !outcome ||
    (outcome.$case === 'denial' && outcome.value === ContentDenial.CONTENT_DENIAL_NOT_FOUND)
  ) {
    notFound();
  }
  if (outcome.$case === 'denial') {
    return (
      <DeniedPage
        signedInAs={person.account}
        title={(await getTranslations('Polls'))('title')}
        denial={outcome.value}
      />
    );
  }
  const { poll, moderates, mayVote, mayComment } = outcome.value;
  if (!poll) notFound();
  const view = await communityView(poll.communityId);
  if (!view) notFound();
  const t = await getTranslations('Polls');
  const format = await getFormatter();
  const now = (await getNow()).getTime();
  const [author] = await cardsOf([poll.authorId]);
  const ended = poll.endsAt !== undefined && poll.endsAt <= now;
  const mine = poll.authorId === person.account.userId;
  const back = pollsLink(poll.communityId);

  return (
    <SectionPage
      view={view}
      title={poll.question}
      steps={
        <>
          <a href={back}>{t('title')}</a> &gt; {poll.question}
        </>
      }
      after={
        <PollComments poll={poll} view={view} page={pageOf(params.page)} mayComment={mayComment} />
      }
    >
      <CommunityNote note={params.note} />
      <p className={styles.facts}>
        {author && (
          <>
            {t('by')} <a href={profileLink(author.userId)}>{fullName(author)}</a>
            <ManageIcon view={view} userId={author.userId} name={author.firstName} /> ·{' '}
          </>
        )}
        {format.dateTime(poll.createdAt, { dateStyle: 'medium' })}
        {poll.endsAt !== undefined &&
          ` · ${t(ended ? 'ended' : 'endsAt', {
            when: format.dateTime(poll.endsAt, { dateStyle: 'short', timeStyle: 'short' }),
          })}`}
        {` · ${t(poll.openToAll ? 'openToAll' : 'membersOnly')}`}
      </p>
      {poll.descriptionHtml && (
        <div className={styles.description}>
          <FormattedHtml html={poll.descriptionHtml} />
        </div>
      )}
      {mayVote ? (
        <PollBallot poll={poll} />
      ) : (
        <ul className={styles.results}>
          {poll.options.map((option, index) => {
            const share = poll.totalVotes ? option.votes / poll.totalVotes : 0;
            return (
              <li key={index} className={poll.voted.includes(index) ? styles.chosen : undefined}>
                <span className={styles.option}>
                  <PollImage option={option} />
                  {option.text}
                </span>
                <span className={styles.bar}>
                  <span style={{ width: `${share * 100}%` }} />
                </span>
                <span className={styles.count}>
                  {format.number(share, { style: 'percent' })} ({option.votes})
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.total}>
        {t('votes', { count: poll.totalVotes })}
        {poll.voted.length > 0 && ` · ${t('youVoted')}`}
      </p>
      <div className={styles.tools}>
        {(moderates || mine) && (
          <form action={deletePoll}>
            <input type="hidden" name="pid" value={poll.id} />
            <LinkButton>{t('delete')}</LinkButton>
          </form>
        )}
        {!mine && <ReportThis kind="poll" communityId={poll.communityId} id={poll.id} />}
      </div>
    </SectionPage>
  );
}
