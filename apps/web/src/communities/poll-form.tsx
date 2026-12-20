'use client';

import {
  MAX_OPTION_LENGTH,
  MAX_POLL_OPTIONS,
  MAX_QUESTION_LENGTH,
  MIN_POLL_OPTIONS,
} from '@orkult/contracts/community-rules';
import { ErrorText, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { createPoll } from './actions.ts';
import { MomentInput } from './moment-input.tsx';
import styles from './post-form.module.css';

/** "criar enquete": the question, its options, and, if chosen, when it ends [inferred]. */
export function PollForm({ communityId, cancel }: { communityId: string; cancel: string }) {
  const t = useTranslations('PollForm');
  const [state, send, sending] = useActionState(createPoll, {});
  const [count, setCount] = useState(MIN_POLL_OPTIONS + 1);
  const [ends, setEnds] = useState(false);

  return (
    <SendOnce className={styles.form} send={send} sending={sending}>
      <input type="hidden" name="cmm" value={communityId} />
      <label className={styles.field}>
        {t('question')}
        <input name="question" maxLength={MAX_QUESTION_LENGTH} required />
      </label>
      <fieldset className={styles.options}>
        <legend>{t('options')}</legend>
        {Array.from({ length: count }, (_, index) => (
          <input
            // The fields only grow: each keeps its place.
            key={index}
            name="option"
            aria-label={t('option', { number: index + 1 })}
            maxLength={MAX_OPTION_LENGTH}
            required={index < MIN_POLL_OPTIONS}
          />
        ))}
        {count < MAX_POLL_OPTIONS && (
          <button type="button" className={styles.more} onClick={() => setCount(count + 1)}>
            {t('addOption')}
          </button>
        )}
      </fieldset>
      <label className={styles.check}>
        <input
          type="checkbox"
          name="ends"
          checked={ends}
          onChange={(event) => setEnds(event.target.checked)}
        />{' '}
        {t('ends')}
      </label>
      {ends && <MomentInput name="endsAt" label={t('endsAt')} />}
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('create')}</SmallButton>
        <SmallButtonLink href={cancel}>{t('cancel')}</SmallButtonLink>
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
