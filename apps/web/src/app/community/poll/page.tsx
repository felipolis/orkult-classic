import { ContentDenial } from '@orkult/contracts/communities';
import { LinkButton, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getNow, getTranslations } from 'next-intl/server';
import { deletePoll, vote } from '../../../communities/actions.ts';
import { communityView } from '../../../communities/community.ts';
import { DeniedPage } from '../../../communities/content-denied.tsx';
import { pollsLink } from '../../../communities/links.ts';
import { fullName, profileLink } from '../../../people/names.ts';
import { cardsOf, requirePerson } from '../../../people/person.ts';
import { communities } from '../../../server/communities.ts';
import { unlessInvalid } from '../../../server/connect.ts';
import { SectionPage } from '../section-page.tsx';
import styles from './poll.module.css';

type PollPageProps = { searchParams: Promise<{ pid?: string }> };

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
 * A poll: members who have not voted choose an option; then everyone sees how many chose each,
 * as bars [inferred: no capture of a poll of 2008]. Its author, the owner and moderators delete it.
 */
export default async function PollPage({ searchParams }: PollPageProps) {
  const { person, outcome } = await pollOf((await searchParams).pid);
  if (
    !outcome ||
    (outcome.$case === 'denial' && outcome.value === ContentDenial.CONTENT_DENIAL_NOT_FOUND)
  ) {
    notFound();
  }
  if (outcome.$case === 'denial') {
    return (
      <DeniedPage
        signedInAs={person.account.email}
        title={(await getTranslations('Polls'))('title')}
        denial={outcome.value}
      />
    );
  }
  const { poll, moderates, mayVote } = outcome.value;
  if (!poll) notFound();
  const view = await communityView(poll.communityId);
  if (!view) notFound();
  const t = await getTranslations('Polls');
  const format = await getFormatter();
  const now = (await getNow()).getTime();
  const [author] = await cardsOf([poll.authorId]);
  const ended = poll.endsAt !== undefined && poll.endsAt <= now;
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
    >
      <p className={styles.facts}>
        {author && (
          <>
            {t('by')} <a href={profileLink(author.userId)}>{fullName(author)}</a> ·{' '}
          </>
        )}
        {format.dateTime(poll.createdAt, { dateStyle: 'medium' })}
        {poll.endsAt !== undefined &&
          ` · ${t(ended ? 'ended' : 'endsAt', {
            when: format.dateTime(poll.endsAt, { dateStyle: 'short', timeStyle: 'short' }),
          })}`}
      </p>
      {mayVote ? (
        <form action={vote} className={styles.vote}>
          <input type="hidden" name="pid" value={poll.id} />
          <fieldset>
            <legend className={styles.hidden}>{poll.question}</legend>
            {poll.options.map((option, index) => (
              // An option is its place in the poll, the number a vote sends.
              <label key={index}>
                <input type="radio" name="option" value={index} required /> {option.text}
              </label>
            ))}
          </fieldset>
          <SmallButton>{t('vote')}</SmallButton>
        </form>
      ) : (
        <ul className={styles.results}>
          {poll.options.map((option, index) => {
            const share = poll.totalVotes ? option.votes / poll.totalVotes : 0;
            return (
              <li key={index} className={poll.voted === index ? styles.chosen : undefined}>
                <span className={styles.option}>{option.text}</span>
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
        {poll.voted !== undefined && ` · ${t('youVoted')}`}
      </p>
      {(moderates || poll.authorId === person.account.userId) && (
        <form action={deletePoll} className={styles.delete}>
          <input type="hidden" name="pid" value={poll.id} />
          <LinkButton>{t('delete')}</LinkButton>
        </form>
      )}
    </SectionPage>
  );
}
