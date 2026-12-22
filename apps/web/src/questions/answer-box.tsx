'use client';

import { MAX_ANSWER_LENGTH } from '@orkult/contracts/question-rules';
import { ErrorText, LinkButton, SendOnce, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useId, useState } from 'react';
import { type AnswerFormState, answerQuestion } from './actions.ts';
import styles from './question-item.module.css';

type AnswerBoxProps = { questionId: string; askerFirstName: string; back: string };

/** "responder": the box opens under the question, as the one of a scrap. */
export function AnswerBox({ questionId, askerFirstName, back }: AnswerBoxProps) {
  const t = useTranslations('Questions');
  const [open, setOpen] = useState(false);
  const [state, send, sending] = useActionState<AnswerFormState, FormData>(answerQuestion, {});
  const id = useId();
  if (!open) {
    return (
      <LinkButton type="button" onClick={() => setOpen(true)}>
        {t('answer')}
      </LinkButton>
    );
  }
  return (
    <SendOnce className={styles.answerForm} send={send} sending={sending}>
      <input type="hidden" name="id" value={questionId} />
      <input type="hidden" name="back" value={back} />
      <label htmlFor={id}>{t('yourAnswer', { name: askerFirstName })}</label>
      <textarea
        id={id}
        name="text"
        rows={3}
        maxLength={MAX_ANSWER_LENGTH}
        defaultValue={state.typed}
        required
        // biome-ignore lint/a11y/noAutofocus: "responder" opens the box to be written in.
        autoFocus
      />
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('sendAnswer')}</SmallButton>
        <SmallButton type="button" onClick={() => setOpen(false)}>
          {t('cancel')}
        </SmallButton>
        {state.error && <ErrorText>{t(`answerErrors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
