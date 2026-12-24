'use client';

import {
  MAX_OPTION_LENGTH,
  MAX_POLL_DESCRIPTION_LENGTH,
  MAX_POLL_OPTIONS,
  MAX_QUESTION_LENGTH,
  MIN_POLL_OPTIONS,
} from '@orkult/contracts/community-rules';
import { PHOTO_TYPES } from '@orkult/contracts/media-rules';
import { ErrorText, SendOnce, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { useOnAwake } from '@/lib/awake.ts';
import styles from '../forum/post-form.module.css';
import { MomentInput } from '../moment-input.tsx';
import { createPoll } from './actions.ts';
import { smallImage } from './small-image.ts';

/**
 * "criar enquete" (Help 60493, 2008): the question, a description, up to thirty options with an
 * image each, when it ends, one answer or several, and who votes [the layout is inferred].
 */
export function PollForm({ communityId, cancel }: { communityId: string; cancel: string }) {
  const t = useTranslations('PollForm');
  const [state, send, sending] = useActionState(createPoll, {});
  const [count, setCount] = useState(MIN_POLL_OPTIONS + 1);
  const [ends, setEnds] = useState(false);
  const endsBox = useOnAwake<HTMLInputElement>(({ checked }) => setEnds(checked));

  return (
    <SendOnce
      className={styles.form}
      send={send}
      sending={sending}
      // After an error, React would empty what was typed.
      onReset={(event) => event.preventDefault()}
    >
      <input type="hidden" name="cmm" value={communityId} />
      <label className={styles.field}>
        {t('question')}
        <input name="question" maxLength={MAX_QUESTION_LENGTH} required />
      </label>
      <label className={styles.field}>
        {t('description')}
        <textarea name="description" rows={3} maxLength={MAX_POLL_DESCRIPTION_LENGTH} />
      </label>
      <fieldset className={styles.options}>
        <legend>{t('options')}</legend>
        {Array.from({ length: count }, (_, index) => (
          // The fields only grow: each keeps its place.
          <OptionField key={index} number={index + 1} required={index < MIN_POLL_OPTIONS} />
        ))}
        {count < MAX_POLL_OPTIONS && (
          <button type="button" className={styles.more} onClick={() => setCount(count + 1)}>
            {t('addOption')}
          </button>
        )}
      </fieldset>
      <label className={styles.check}>
        <input type="checkbox" name="multiple" /> {t('multiple')}
      </label>
      <label className={styles.check}>
        <input
          ref={endsBox}
          type="checkbox"
          name="ends"
          checked={ends}
          onChange={(event) => setEnds(event.target.checked)}
        />{' '}
        {t('ends')}
      </label>
      {ends && <MomentInput name="endsAt" label={t('endsAt')} />}
      <fieldset className={styles.choices}>
        <legend>{t('voters')}</legend>
        <label className={styles.check}>
          <input type="radio" name="voters" value="members" defaultChecked /> {t('members')}
        </label>
        <label className={styles.check}>
          <input type="radio" name="voters" value="anyone" /> {t('anyone')}
        </label>
      </fieldset>
      <p className={styles.hint}>{t('noEditing')}</p>
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('create')}</SmallButton>
        <SmallButtonLink href={cancel}>{t('cancel')}</SmallButtonLink>
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      </div>
    </SendOnce>
  );
}

/** One option, and its image, already small, which goes in the form as text. */
function OptionField({ number, required }: { number: number; required: boolean }) {
  const t = useTranslations('PollForm');
  const [image, setImage] = useState('');
  const [wrong, setWrong] = useState(false);

  async function choose(file: File | undefined) {
    const small = file && (await smallImage(file));
    setImage(small ?? '');
    setWrong(file !== undefined && !small);
  }

  return (
    <div className={styles.option}>
      <input
        name="option"
        aria-label={t('option', { number })}
        maxLength={MAX_OPTION_LENGTH}
        required={required || image !== ''}
      />
      <input type="hidden" name="image" value={image} />
      {image ? (
        <>
          {/* biome-ignore lint/performance/noImgElement: made in this page, nothing to optimise. */}
          <img src={image} alt="" />
          <button type="button" className={styles.more} onClick={() => setImage('')}>
            {t('removeImage')}
          </button>
        </>
      ) : (
        <label className={styles.addImage}>
          {t('addImage')}
          <input
            type="file"
            accept={PHOTO_TYPES.join(',')}
            aria-label={t('imageOf', { number })}
            onChange={(event) => choose(event.target.files?.[0])}
          />
        </label>
      )}
      {wrong && <ErrorText>{t('errors.badImage')}</ErrorText>}
    </div>
  );
}
