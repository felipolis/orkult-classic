'use client';

import { MAX_PHOTO_COMMENT_LENGTH } from '@orkult/contracts/media-rules';
import { ErrorText, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { commentPhoto } from './actions.ts';
import styles from './comment-form.module.css';

/** The box under the photo, with "postar comentário" (mai/2008). */
export function CommentForm({ photoId }: { photoId: string }) {
  const t = useTranslations('Photo');
  const [state, send, sending] = useActionState(commentPhoto, {});
  return (
    <SendOnce className={styles.form} send={send} sending={sending}>
      <input type="hidden" name="pid" value={photoId} />
      <textarea
        name="text"
        rows={3}
        maxLength={MAX_PHOTO_COMMENT_LENGTH}
        defaultValue={state.typed}
        aria-label={t('commentLabel')}
        required
      />
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('postComment')}</SmallButton>
        {state.error && <ErrorText>{t(`commentErrors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
