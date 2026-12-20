'use client';

import {
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_TITLE_LENGTH,
  MAX_PLACE_LENGTH,
} from '@orkult/contracts/community-rules';
import { ErrorText, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { createEvent } from './actions.ts';
import { MomentInput } from './moment-input.tsx';
import styles from './post-form.module.css';

/** "criar evento": what, when, where and the details [the labels of the events of nov/2008]. */
export function EventForm({ communityId, cancel }: { communityId: string; cancel: string }) {
  const t = useTranslations('EventForm');
  const [state, send, sending] = useActionState(createEvent, {});

  return (
    <SendOnce className={styles.form} send={send} sending={sending}>
      <input type="hidden" name="cmm" value={communityId} />
      <label className={styles.field}>
        {t('title')}
        <input name="title" maxLength={MAX_EVENT_TITLE_LENGTH} required />
      </label>
      <MomentInput name="startsAt" label={t('when')} />
      <label className={styles.field}>
        {t('where')}
        <input name="place" maxLength={MAX_PLACE_LENGTH} required />
      </label>
      <label className={styles.field}>
        {t('details')}
        <textarea name="description" rows={4} maxLength={MAX_EVENT_DESCRIPTION_LENGTH} />
      </label>
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('create')}</SmallButton>
        <SmallButtonLink href={cancel}>{t('cancel')}</SmallButtonLink>
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
