import type { Poll } from '@orkult/contracts/communities';
import { getFormatter, getNow, getTranslations } from 'next-intl/server';
import { pollLink } from './links.ts';
import styles from './poll-list.module.css';

/** The polls of the community, the newest first, with their votes and whether they ended [inferred]. */
export async function PollList({ polls }: { polls: Poll[] }) {
  const t = await getTranslations('Polls');
  const format = await getFormatter();
  const now = (await getNow()).getTime();

  return (
    <ul className={styles.polls}>
      {polls.map((poll) => {
        const ended = poll.endsAt !== undefined && poll.endsAt <= now;
        return (
          <li key={poll.id}>
            <a className={styles.question} href={pollLink(poll.id)}>
              {poll.question}
            </a>
            <span className={styles.facts}>
              {t('votes', { count: poll.totalVotes })}
              {poll.endsAt !== undefined &&
                ` · ${t(ended ? 'ended' : 'endsAt', {
                  when: format.dateTime(poll.endsAt, { dateStyle: 'short', timeStyle: 'short' }),
                })}`}
              {poll.voted !== undefined && ` · ${t('youVoted')}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
