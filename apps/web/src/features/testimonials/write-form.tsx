'use client';

import { MAX_TESTIMONIAL_LENGTH } from '@orkult/contracts/scrap-rules';
import { ErrorText, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { useOnAwake } from '@/lib/awake.ts';
import { type WriteFormState, writeTestimonial } from './actions.ts';
import styles from './write-form.module.css';

type WriteFormProps = { ownerId: string; ownerFirstName: string; back: string };

/** "Escreva o depoimento (até 1024 caracteres)" and "enviar" [the button's name is inferred]. */
export function WriteForm({ ownerId, ownerFirstName, back }: WriteFormProps) {
  const t = useTranslations('WriteTestimonial');
  const [state, send, sending] = useActionState<WriteFormState, FormData>(writeTestimonial, {});
  const [length, setLength] = useState(state.typed?.length ?? 0);

  const box = useOnAwake<HTMLTextAreaElement>(({ value }) => setLength(value.length));

  return (
    <form action={send} className={styles.form}>
      <input type="hidden" name="uid" value={ownerId} />
      <label htmlFor="testimonial-text">
        {t('label', { name: ownerFirstName, most: MAX_TESTIMONIAL_LENGTH })}
      </label>
      <textarea
        ref={box}
        id="testimonial-text"
        name="text"
        rows={8}
        maxLength={MAX_TESTIMONIAL_LENGTH}
        defaultValue={state.typed}
        onChange={(event) => setLength(event.target.value.length)}
        // biome-ignore lint/a11y/noAutofocus: the page is only for writing this.
        autoFocus
      />
      <p className={styles.left}>{t('left', { count: MAX_TESTIMONIAL_LENGTH - length })}</p>
      {state.error && (
        <ErrorText>
          {t(state.error, { name: ownerFirstName, most: MAX_TESTIMONIAL_LENGTH })}
        </ErrorText>
      )}
      <p className={styles.note}>{t('note', { name: ownerFirstName })}</p>
      <div className={styles.buttons}>
        <SmallButton disabled={sending}>{t('send')}</SmallButton>
        <SmallButtonLink href={back}>{t('cancel')}</SmallButtonLink>
      </div>
    </form>
  );
}
