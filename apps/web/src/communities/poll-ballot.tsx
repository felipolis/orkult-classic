import type { Poll } from '@orkult/contracts/communities';
import { SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { vote } from './actions.ts';
import styles from './poll-ballot.module.css';
import { PollImage } from './poll-image.tsx';

/**
 * The options of a poll to vote on, one or several, and whether the vote is shown to others next
 * to a comment (Help 60498, 2008). On the poll's page and on the community's.
 */
export async function PollBallot({ poll }: { poll: Poll }) {
  const t = await getTranslations('Polls');
  return (
    <form action={vote} className={styles.ballot}>
      <input type="hidden" name="pid" value={poll.id} />
      <fieldset>
        <legend>{t(poll.multiple ? 'chooseSome' : 'chooseOne')}</legend>
        {poll.options.map((option, index) => (
          // An option is its place in the poll, the number a vote sends.
          <label key={index}>
            <input
              type={poll.multiple ? 'checkbox' : 'radio'}
              name="option"
              value={index}
              required={!poll.multiple}
            />
            <PollImage option={option} />
            <span>{option.text}</span>
          </label>
        ))}
      </fieldset>
      <label className={styles.visible}>
        <input type="checkbox" name="visible" /> {t('visible')}
      </label>
      <SmallButton>{t('vote')}</SmallButton>
    </form>
  );
}
