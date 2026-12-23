'use client';

import { MAX_POST_LENGTH, MAX_TOPIC_TITLE_LENGTH } from '@orkult/contracts/community-rules';
import { ErrorText, SendOnce, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { createTopic, reply } from './actions.ts';
import styles from './post-form.module.css';

type PostFormProps = (
  | { topicId: string; communityId?: never; cancel?: never }
  | { communityId: string; topicId?: never; cancel: string }
) & {
  /** Whether the owner lets members post without their name. */
  anonymous: boolean;
};

/**
 * A new topic (its title and first post) or an answer at the end of one: the same text as a
 * scrap, with its styles and smileys, with one's name or, where the owner lets it, without
 * (Help 11719) [the form of 2008 is inferred].
 */
export function PostForm({ topicId, communityId, cancel, anonymous }: PostFormProps) {
  const t = useTranslations('PostForm');
  const [state, send, sending] = useActionState(topicId ? reply : createTopic, {});

  return (
    <SendOnce className={styles.form} send={send} sending={sending}>
      {topicId ? (
        <input type="hidden" name="tid" value={topicId} />
      ) : (
        <>
          <input type="hidden" name="cmm" value={communityId} />
          <label className={styles.field}>
            {t('title')}
            <input name="title" maxLength={MAX_TOPIC_TITLE_LENGTH} required />
          </label>
        </>
      )}
      <label className={styles.field}>
        {t(topicId ? 'reply' : 'message')}
        <textarea name="body" rows={topicId ? 5 : 8} maxLength={MAX_POST_LENGTH} required />
      </label>
      {anonymous && (
        <label className={styles.check}>
          <input type="checkbox" name="anonymous" /> {t('anonymous')}
        </label>
      )}
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t(topicId ? 'send' : 'create')}</SmallButton>
        {cancel && <SmallButtonLink href={cancel}>{t('cancel')}</SmallButtonLink>}
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
