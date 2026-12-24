'use client';

import { PHOTO_TYPES } from '@orkult/contracts/media-rules';
import { MAX_PHOTO_BYTES } from '@orkult/contracts/people-rules';
import type { Crop } from '@orkult/contracts/profiles';
import { ErrorText, SendOnce } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { useOnAwake } from '@/lib/awake.ts';
import { type PhotoFormState, setPhoto } from '../actions.ts';
import { CropBox } from './crop-box.tsx';
import styles from './photo-form.module.css';

/**
 * Sends a new photo: choosing the file opens the box that crops it, and the answer there sends it.
 * A file too big is caught here too, before it travels.
 */
export function PhotoForm() {
  const t = useTranslations('PhotoForm');
  const form = useRef<HTMLFormElement>(null);
  const [state, send, sending] = useActionState(setPhoto, {});
  const [chosen, setChosen] = useState<string>();
  const [problem, setProblem] = useState<PhotoFormState['error']>();
  const error = problem ?? state.error;
  const kilobytes = MAX_PHOTO_BYTES / 1024;

  useEffect(() => () => void (chosen && URL.revokeObjectURL(chosen)), [chosen]);

  function choose(file: File | undefined): void {
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) {
      giveUp('tooBig');
      return;
    }
    setProblem(undefined);
    setChosen(URL.createObjectURL(file));
  }

  const picker = useOnAwake<HTMLInputElement>(({ files }) => choose(files?.[0]));

  /** Nothing is sent, and the same file can be chosen again. */
  function giveUp(why?: PhotoFormState['error']): void {
    setChosen(undefined);
    setProblem(why);
    form.current?.reset();
  }

  function answer(part?: Crop): void {
    if (!form.current) return;
    const data = new FormData(form.current);
    if (part) data.set('crop', JSON.stringify(part));
    setChosen(undefined);
    startTransition(() => send(data));
  }

  return (
    <>
      <SendOnce ref={form} className={styles.form} send={send} sending={sending}>
        {error && <ErrorText>{t(`errors.${error}`, { kilobytes })}</ErrorText>}
        <p>{t('rules', { kilobytes })}</p>
        <input
          ref={picker}
          type="file"
          name="photo"
          accept={PHOTO_TYPES.join(',')}
          aria-label={t('choose')}
          disabled={sending}
          onChange={(event) => choose(event.target.files?.[0])}
        />
        {sending && <p role="status">{t('sending')}</p>}
      </SendOnce>
      {chosen && (
        <CropBox
          source={chosen}
          onCrop={answer}
          onUseOriginal={() => answer()}
          onCancel={() => giveUp()}
          onBroken={() => giveUp('notAPhoto')}
        />
      )}
    </>
  );
}
