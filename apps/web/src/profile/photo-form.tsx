'use client';

import { MAX_PHOTO_BYTES } from '@orkult/contracts/people-rules';
import { ErrorText, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { setPhoto } from './actions.ts';
import styles from './photo-form.module.css';

/** Sends a new photo. A file too big is caught here too, before it travels. */
export function PhotoForm() {
  const t = useTranslations('PhotoForm');
  const [state, send, sending] = useActionState(setPhoto, {});
  const tooBig = t('errors.tooBig', { kilobytes: MAX_PHOTO_BYTES / 1024 });

  return (
    <SendOnce className={styles.form} send={send} sending={sending} key={JSON.stringify(state)}>
      {state.error && (
        <ErrorText>{state.error === 'tooBig' ? tooBig : t('errors.notAPhoto')}</ErrorText>
      )}
      <p>{t('rules', { kilobytes: MAX_PHOTO_BYTES / 1024 })}</p>
      <input
        type="file"
        name="photo"
        accept="image/jpeg,image/png,image/gif"
        aria-label={t('choose')}
        required
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.setCustomValidity(file && file.size > MAX_PHOTO_BYTES ? tooBig : '');
        }}
      />
      <SmallButton aria-disabled={sending}>{t('send')}</SmallButton>
    </SendOnce>
  );
}
