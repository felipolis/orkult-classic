import type { Poll } from '@orkult/contracts/communities';
import { getFormatter, getNow, getTranslations } from 'next-intl/server';
import { pollLink } from '../links.ts';
import { SpamBox } from '../report-spam.tsx';
import styles from './poll-list.module.css';

type PollListProps = {
  polls: Poll[];
  /** On the page of the polls, a box beside each, to report them as spam. */
  selectable?: boolean;
};

/** The polls of the community, the newest first, with their votes and whether they ended [inferred]. */
export async function PollList({ polls, selectable }: PollListProps) {
  const t = await getTranslations('Polls');
  const format = await getFormatter();
  const now = (await getNow()).getTime();

  return (
    <ul className={styles.polls}>
      {polls.map((poll) => {
        const ended = poll.endsAt !== undefined && poll.endsAt <= now;
        return (
          <li key={poll.id}>
            <span>
              {selectable && (
                <>
                  <SpamBox id={poll.id} label={poll.question} />{' '}
                </>
              )}
              <a className={styles.question} href={pollLink(poll.id)}>
                {poll.question}
              </a>
            </span>
            <span className={styles.facts}>
              {t('votes', { count: poll.totalVotes })}
              {poll.endsAt !== undefined &&
                ` · ${t(ended ? 'ended' : 'endsAt', {
                  when: format.dateTime(poll.endsAt, { dateStyle: 'short', timeStyle: 'short' }),
                })}`}
              {poll.voted.length > 0 && ` · ${t('youVoted')}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
