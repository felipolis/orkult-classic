'use client';

import type { Event } from '@orkult/contracts/communities';
import {
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_TITLE_LENGTH,
  MAX_PLACE_LENGTH,
} from '@orkult/contracts/community-rules';
import { ErrorText, SendOnce, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useRef, useState } from 'react';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { useAwake } from '@/lib/awake.ts';
import styles from '../forum/post-form.module.css';
import { MomentInput } from '../moment-input.tsx';
import { previewEvent, saveEvent } from './actions.ts';

type EventFormProps = {
  communityId: string;
  /** The event its author is changing. */
  event?: Event;
  cancel: string;
};

/**
 * "criar evento", and its author changing it: what, when, where and the details, which
 * "visualizar" shows first (Help 82421) [the labels are those of the events of nov/2008].
 */
export function EventForm({ communityId, event, cancel }: EventFormProps) {
  const t = useTranslations('EventForm');
  const [state, send, sending] = useActionState(saveEvent, {});
  const awake = useAwake();
  const details = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState<string>();

  return (
    <SendOnce
      className={styles.form}
      send={send}
      sending={sending}
      // After an error, React would empty what was typed.
      onReset={(reset) => reset.preventDefault()}
    >
      <input type="hidden" name="cmm" value={communityId} />
      {event && <input type="hidden" name="eid" value={event.id} />}
      <label className={styles.field}>
        {t('title')}
        <input
          name="title"
          defaultValue={event?.title}
          maxLength={MAX_EVENT_TITLE_LENGTH}
          required
        />
      </label>
      <MomentInput name="startsAt" label={t('when')} initial={event?.startsAt} />
      <label className={styles.field}>
        {t('where')}
        <input name="place" defaultValue={event?.place} maxLength={MAX_PLACE_LENGTH} required />
      </label>
      <label className={styles.field}>
        {t('details')}
        <textarea
          ref={details}
          name="description"
          rows={5}
          defaultValue={event?.description}
          maxLength={MAX_EVENT_DESCRIPTION_LENGTH}
        />
      </label>
      {preview !== undefined && (
        <section className={styles.preview} aria-label={t('preview')} aria-live="polite">
          {preview ? <FormattedHtml html={preview} /> : t('nothingToPreview')}
        </section>
      )}
      <div className={styles.buttons}>
        <SmallButton disabled={!awake} aria-disabled={sending}>
          {t(event ? 'save' : 'create')}
        </SmallButton>
        <SmallButton
          type="button"
          onClick={async () =>
            setPreview(await previewEvent(communityId, details.current?.value ?? ''))
          }
        >
          {t('preview')}
        </SmallButton>
        <SmallButtonLink href={cancel}>{t('cancel')}</SmallButtonLink>
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}
