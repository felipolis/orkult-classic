'use client';

import { MAX_TEASER_LENGTH } from '@orkult/contracts/people-rules';
import { ErrorText, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { sendTeaser, type TeaserFormState } from './actions.ts';
import { READY_TEASERS } from './links.ts';
import styles from './teaser-form.module.css';

type TeaserFormProps = { ownerId: string; ownerFirstName: string; back: string };

const OWN = 'own';

/**
 * A ready phrase or one's own, and "Remember, play nice!", as the Help of May 2008 says. The
 * layout and the Portuguese words are inferred.
 */
export function TeaserForm({ ownerId, ownerFirstName, back }: TeaserFormProps) {
  const t = useTranslations('Teaser');
  const [state, send, sending] = useActionState<TeaserFormState, FormData>(sendTeaser, {});
  const [choice, setChoice] = useState(state.choice ?? READY_TEASERS[0]);

  return (
    <form action={send} className={styles.form}>
      <input type="hidden" name="uid" value={ownerId} />
      <fieldset>
        <legend>{t('pick', { name: ownerFirstName })}</legend>
        {READY_TEASERS.map((ready) => (
          <label key={ready}>
            <input
              type="radio"
              name="choice"
              value={ready}
              checked={choice === ready}
              onChange={() => setChoice(ready)}
            />
            {t(`ready.${ready}`)}
          </label>
        ))}
        <label>
          <input
            type="radio"
            name="choice"
            value={OWN}
            checked={choice === OWN}
            onChange={() => setChoice(OWN)}
          />
          {t('own', { most: MAX_TEASER_LENGTH })}
        </label>
        <textarea
          name="text"
          rows={3}
          maxLength={MAX_TEASER_LENGTH}
          defaultValue={state.typed}
          aria-label={t('own', { most: MAX_TEASER_LENGTH })}
          onFocus={() => setChoice(OWN)}
        />
      </fieldset>
      {state.error && (
        <ErrorText>{t(state.error, { name: ownerFirstName, most: MAX_TEASER_LENGTH })}</ErrorText>
      )}
      <p className={styles.note}>{t('note', { name: ownerFirstName })}</p>
      <div className={styles.buttons}>
        <SmallButton disabled={sending}>{t('send')}</SmallButton>
        <SmallButtonLink href={back}>{t('cancel')}</SmallButtonLink>
      </div>
    </form>
  );
}
