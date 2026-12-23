'use client';

import { MAX_POLL_COMMENT_LENGTH } from '@orkult/contracts/community-rules';
import { ErrorText, SendOnce, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import styles from '../forum/post-form.module.css';
import { commentPoll } from './actions.ts';

/** "publicar novo comentário" under a poll (Help 60500, 2008). */
export function PollCommentForm({ pollId }: { pollId: string }) {
  const t = useTranslations('PollComments');
  const [state, send, sending] = useActionState(commentPoll, {});
  return (
    <SendOnce
      className={styles.form}
      send={send}
      sending={sending}
      // After an error, React would empty what was typed.
      onReset={(event) => event.preventDefault()}
    >
      <input type="hidden" name="pid" value={pollId} />
      <label className={styles.field}>
        {t('yours')}
        <textarea name="body" rows={3} maxLength={MAX_POLL_COMMENT_LENGTH} required />
      </label>
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('post')}</SmallButton>
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
