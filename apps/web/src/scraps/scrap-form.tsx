'use client';

import { ALBUM_PHOTO_TYPES } from '@orkult/contracts/media-rules';
import { MAX_SCRAP_LENGTH } from '@orkult/contracts/scrap-rules';
import { LinkButton, SmallButton } from '@orkult/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';
import { FormattedHtml } from '../formatting/formatted-html.tsx';
import type { UploadError } from '../photos/actions.ts';
import { sendPhoto } from '../photos/send-photo.ts';
import { type Denial, previewScrap, sendScrap } from './actions.ts';
import styles from './scrap-form.module.css';

/** While Kafka or a service is away, the same scrap is sent again after these waits, then given up. */
const RETRY_AFTER_S = [1, 2, 4, 8, 15, 30];

type Problem = { denial: Denial } | { waitSeconds: number } | { notNow: true };

/** "adicionar foto": the file chosen, on its way to the album of scraps, or there. */
type AddedPhoto =
  | { name: string; sending: true }
  | { name: string; photoId: string }
  | { name: string; error: UploadError | 'failed' };

type ScrapFormProps = {
  ownerId: string;
  /** Whose page it goes to, for the messages about it. */
  ownerFirstName: string;
  /** An answer: it goes to the author's page, and the box is small. */
  replyTo?: string;
  onCancel?: () => void;
};

/**
 * The box at the top of a scrapbook, and the one that opens under "Responder". Each text gets its
 * own key: sent many times, by a double click or after a fall, it is written once.
 */
export function ScrapForm({ ownerId, ownerFirstName, replyTo, onCancel }: ScrapFormProps) {
  const t = useTranslations('ScrapForm');
  const router = useRouter();
  const fieldId = useId();
  const [text, setText] = useState('');
  // What is in the box now, which may have changed while a scrap was on its way.
  const current = useRef('');
  const sendKey = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const [preview, setPreview] = useState<string>();
  const [sent, setSent] = useState(false);
  const [photo, setPhoto] = useState<AddedPhoto>();
  const fileInput = useRef<HTMLInputElement>(null);
  const photoId = photo && 'photoId' in photo ? photo.photoId : undefined;

  function edit(value: string) {
    current.current = value;
    setText(value);
    // Another text is another scrap.
    sendKey.current = crypto.randomUUID();
    setPreview(undefined);
    setSent(false);
  }

  /** The photo goes to the album of scraps at once; the scrap only names it. */
  async function addPhoto(file: File | undefined) {
    if (!file) return;
    // Another photo is another scrap.
    sendKey.current = crypto.randomUUID();
    setSent(false);
    setPhoto({ name: file.name, sending: true });
    const result = await sendPhoto({ scrapsAlbum: true }, file);
    setPhoto({ name: file.name, ...result });
  }

  function removePhoto() {
    sendKey.current = crypto.randomUUID();
    setPhoto(undefined);
    if (fileInput.current) fileInput.current.value = '';
  }

  async function send() {
    if (sending || (photo && 'sending' in photo)) return;
    setSending(true);
    setProblem(undefined);
    setPreview(undefined);
    try {
      const draft = { ownerId, text, sendKey: sendKey.current, replyTo, photoId };
      for (const wait of [0, ...RETRY_AFTER_S]) {
        if (wait > 0) await new Promise((done) => setTimeout(done, wait * 1_000));
        const result = await sendScrap(draft);
        if ('tryAgain' in result) continue;
        if ('sent' in result) {
          // Whatever was typed in the meantime is another scrap: it stays.
          if (current.current === draft.text) edit('');
          if (draft.photoId) removePhoto();
          setSent(true);
          router.refresh();
        } else {
          setProblem(result);
        }
        return;
      }
      setProblem({ notNow: true });
    } finally {
      setSending(false);
    }
  }

  async function showPreview() {
    setProblem(undefined);
    const result = await previewScrap(ownerId, text);
    if ('html' in result) setPreview(result.html);
    else if ('denial' in result) setProblem(result);
    else setProblem({ notNow: true });
  }

  const message = problem && (
    <p className={styles.problem} role="alert">
      {'denial' in problem
        ? t(`denials.${problem.denial}`, { max: MAX_SCRAP_LENGTH, name: ownerFirstName })
        : 'waitSeconds' in problem
          ? t('wait', { minutes: Math.max(1, Math.ceil(problem.waitSeconds / 60)) })
          : t('notNow')}
    </p>
  );

  return (
    <form
      className={replyTo ? styles.reply : styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <label className={styles.label} htmlFor={fieldId}>
        {replyTo ? t('replyLabel', { name: ownerFirstName }) : t('label')}
      </label>
      <textarea
        id={fieldId}
        className={styles.text}
        value={text}
        onChange={(event) => edit(event.target.value)}
        placeholder={t('placeholder')}
        maxLength={MAX_SCRAP_LENGTH}
        // biome-ignore lint/a11y/noAutofocus: "Responder" opens the box to be written in.
        autoFocus={replyTo !== undefined}
      />
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{replyTo ? t('sendReply') : t('send')}</SmallButton>
        <SmallButton type="button" onClick={() => void showPreview()}>
          {t('preview')}
        </SmallButton>
        {!replyTo && (
          <>
            <SmallButton type="button" onClick={() => fileInput.current?.click()}>
              {t('addPhoto')}
            </SmallButton>
            <input
              ref={fileInput}
              className={styles.file}
              type="file"
              accept={ALBUM_PHOTO_TYPES.join(',')}
              aria-label={t('addPhoto')}
              tabIndex={-1}
              onChange={(event) => void addPhoto(event.target.files?.[0])}
            />
          </>
        )}
        {onCancel ? (
          <SmallButton type="button" onClick={onCancel}>
            {t('cancel')}
          </SmallButton>
        ) : (
          <a className={styles.tips} href="/scraps/tips" target="_blank" rel="noopener">
            {t('tips')}
          </a>
        )}
        <span className={styles.status} aria-live="polite">
          {sending ? t('sending') : sent && replyTo ? t('replySent', { name: ownerFirstName }) : ''}
        </span>
      </div>
      {photo && (
        <p className={'error' in photo ? styles.problem : styles.photo} aria-live="polite">
          {t('photo', { name: photo.name })}{' '}
          {'sending' in photo
            ? t('photoSending')
            : 'error' in photo
              ? t(`photoErrors.${photo.error}`)
              : t('photoAdded')}{' '}
          <LinkButton type="button" onClick={removePhoto}>
            {t('removePhoto')}
          </LinkButton>
        </p>
      )}
      {message}
      {preview !== undefined && (
        <div className={styles.preview}>
          <b>{t('previewTitle')}</b>
          <FormattedHtml html={preview} />
        </div>
      )}
    </form>
  );
}
