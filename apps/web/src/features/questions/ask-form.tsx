'use client';

import {
  MAX_FRIENDS_CHOSEN,
  MAX_LABEL_LENGTH,
  MAX_QUESTION_LENGTH,
  suggestLabels,
} from '@orkult/contracts/question-rules';
import { ErrorText, LinkButton, SendOnce, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useId, useState } from 'react';
import { useOnAwake } from '@/lib/awake.ts';
import { type AskFormState, askFriends } from './actions.ts';
import styles from './ask-form.module.css';

type AskFormProps = {
  /** The friends one may ask: those not ignored either way. */
  friends: { id: string; name: string }[];
};

/**
 * The question, its label and whom to ask, as Orkut told of it in November 2007: labels are
 * suggested from the question, and it goes among all friends or to the ones chosen.
 */
export function AskForm({ friends }: AskFormProps) {
  const t = useTranslations('Questions');
  const [state, send, sending] = useActionState<AskFormState, FormData>(askFriends, {});
  const [text, setText] = useState('');
  const [label, setLabel] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const textField = useOnAwake<HTMLTextAreaElement>(({ value }) => setText(value));
  const labelField = useOnAwake<HTMLInputElement>(({ value }) => setLabel(value));
  const chosenOnly = useOnAwake<HTMLInputElement>(({ checked }) => setChoosing(checked));
  const id = useId();
  const suggested = suggestLabels(text).map((name) => t(`labels.${name}`));

  function choose(friendId: string, on: boolean) {
    const next = new Set(chosen);
    if (on) next.add(friendId);
    else next.delete(friendId);
    setChosen(next);
  }

  return (
    <SendOnce
      className={styles.form}
      send={send}
      sending={sending}
      // After an error, React would uncheck what was chosen, though the state still has it.
      onReset={(event) => event.preventDefault()}
    >
      <label className={styles.title} htmlFor={`${id}-text`}>
        {t('yourQuestion')}
      </label>
      <textarea
        ref={textField}
        id={`${id}-text`}
        name="text"
        rows={3}
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={MAX_QUESTION_LENGTH}
        required
      />
      <div className={styles.line}>
        <label htmlFor={`${id}-label`}>{t('label')}</label>
        <input
          ref={labelField}
          id={`${id}-label`}
          name="label"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          maxLength={MAX_LABEL_LENGTH}
        />
        {suggested.length > 0 && (
          <span className={styles.suggested}>
            {t('suggested')}
            {suggested.map((name) => (
              <LinkButton key={name} type="button" onClick={() => setLabel(name)}>
                {name}
              </LinkButton>
            ))}
          </span>
        )}
      </div>
      <fieldset className={styles.whom} aria-label={t('whom')}>
        <label>
          <input
            type="radio"
            name="to"
            value="among"
            checked={!choosing}
            onChange={() => setChoosing(false)}
          />
          <span>
            {t('among')} <span className={styles.note}>{t('amongNote')}</span>
          </span>
        </label>
        <label>
          <input
            ref={chosenOnly}
            type="radio"
            name="to"
            value="chosen"
            checked={choosing}
            onChange={() => setChoosing(true)}
          />
          <span>
            {t('chosen')} <span className={styles.note}>{t('chosenNote')}</span>
          </span>
        </label>
        {choosing && (
          <fieldset className={styles.friends} aria-label={t('chooseFriends')}>
            {friends.length === 0 && <p className={styles.note}>{t('noFriends')}</p>}
            {friends.map((friend) => (
              <label key={friend.id}>
                <input
                  type="checkbox"
                  name="friend"
                  value={friend.id}
                  checked={chosen.has(friend.id)}
                  disabled={!chosen.has(friend.id) && chosen.size >= MAX_FRIENDS_CHOSEN}
                  onChange={(event) => choose(friend.id, event.target.checked)}
                />
                {friend.name}
              </label>
            ))}
          </fieldset>
        )}
      </fieldset>
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('ask')}</SmallButton>
        {state.error && <ErrorText>{t(`askErrors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
