'use client';

import type { Video } from '@orkult/contracts/media';
import {
  MAX_VIDEO_DESCRIPTION_LENGTH,
  MAX_VIDEO_TITLE_LENGTH,
} from '@orkult/contracts/media-rules';
import { ErrorText, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { addVideo, editVideo } from './actions.ts';
import { videosLink } from './links.ts';
import styles from './video-forms.module.css';

/** "Adicionar vídeo" (set/2008): the address is pasted, the title comes from YouTube. */
export function AddVideoForm() {
  const t = useTranslations('Videos');
  const [state, send, sending] = useActionState(addVideo, {});
  return (
    <SendOnce className={styles.add} send={send} sending={sending}>
      <label htmlFor="video-url">{t('url')}</label>
      <input
        id="video-url"
        name="url"
        type="url"
        defaultValue={state.typed}
        placeholder="https://www.youtube.com/watch?v=…"
        required
      />
      <SmallButton aria-disabled={sending}>{t('add')}</SmallButton>
      {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
    </SendOnce>
  );
}

/** "editar": the title and description of a video, as the owner wants them. */
export function EditVideoForm({ video }: { video: Video }) {
  const t = useTranslations('Videos');
  const [state, send, sending] = useActionState(editVideo, {});
  return (
    <SendOnce className={styles.edit} send={send} sending={sending}>
      <input type="hidden" name="id" value={video.id} />
      <label htmlFor="video-title">{t('videoTitle')}</label>
      <input
        id="video-title"
        name="title"
        defaultValue={video.title}
        maxLength={MAX_VIDEO_TITLE_LENGTH}
        required
      />
      <label htmlFor="video-description">{t('description')}</label>
      <textarea
        id="video-description"
        name="description"
        defaultValue={video.description}
        maxLength={MAX_VIDEO_DESCRIPTION_LENGTH}
        rows={3}
      />
      <span />
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('save')}</SmallButton>
        <SmallButtonLink href={videosLink(undefined, video.id)}>{t('cancel')}</SmallButtonLink>
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
