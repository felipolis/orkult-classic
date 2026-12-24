'use client';

import { MAX_SCRAP_LENGTH } from '@orkult/contracts/scrap-rules';
import { LinkButton, SmallButton } from '@orkult/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import type { UploadError } from '@/features/photos/actions.ts';
import { sendPhoto } from '@/features/photos/send-photo.ts';
import { useAwake, useOnAwake } from '@/lib/awake.ts';
import { type Denial, previewScrap, sendScrap } from './actions.ts';
import { PhotoPicker } from './photo-picker.tsx';
import styles from './scrap-form.module.css';

/** While Kafka or a service is away, the same scrap is sent again after these waits, then given up. */
const RETRY_AFTER_S = [1, 2, 4, 8, 15, 30];

type Problem = { denial: Denial } | { waitSeconds: number } | { notNow: true };

/** "adicionar foto": the file chosen, on its way to the album of scraps, or there; or one of it. */
type AddedPhoto =
  | { name: string; sending: true }
  | { name?: string; photoId: string }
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
  const awake = useAwake();
  const [text, setText] = useState('');
  // What is in the box now, which may have changed while a scrap was on its way.
  const current = useRef('');
  const sendKey = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const [preview, setPreview] = useState<string>();
  const [sent, setSent] = useState(false);
  const [photo, setPhoto] = useState<AddedPhoto>();
  const [choosing, setChoosing] = useState(false);
  /** Counts the photos put or taken away: one still travelling then arrives too late. */
  const choices = useRef(0);
  const photoId = photo && 'photoId' in photo ? photo.photoId : undefined;

  function edit(value: string) {
    current.current = value;
    setText(value);
    // Another text is another scrap.
    sendKey.current = crypto.randomUUID();
    setPreview(undefined);
    setSent(false);
  }

  const box = useOnAwake<HTMLTextAreaElement>(({ value }) => edit(value));

  /** The photo goes to the album of scraps at once; the scrap only names it. */
  async function addFile(file: File) {
    putPhoto({ name: file.name, sending: true });
    const choice = choices.current;
    const result = await sendPhoto({ scrapsAlbum: true }, file);
    if (choices.current === choice) setPhoto({ name: file.name, ...result });
  }

  function putPhoto(chosen: AddedPhoto | undefined) {
    choices.current += 1;
    // Another photo is another scrap.
    sendKey.current = crypto.randomUUID();
    setPhoto(chosen);
    setChoosing(false);
    setSent(false);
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
          if (draft.photoId) putPhoto(undefined);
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
        ref={box}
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
        <SmallButton disabled={!awake} aria-disabled={sending}>
          {replyTo ? t('sendReply') : t('send')}
        </SmallButton>
        <SmallButton type="button" onClick={() => void showPreview()}>
          {t('preview')}
        </SmallButton>
        {!replyTo && (
          <SmallButton type="button" onClick={() => setChoosing(true)}>
            {t('addPhoto')}
          </SmallButton>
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
      {choosing && (
        <PhotoPicker
          onFile={(file) => void addFile(file)}
          onPhoto={(id) => putPhoto({ photoId: id })}
          onCancel={() => setChoosing(false)}
        />
      )}
      {photo && (
        <p className={'error' in photo ? styles.problem : styles.photo} aria-live="polite">
          {photo.name === undefined ? t('albumPhoto') : t('photo', { name: photo.name })}{' '}
          {'sending' in photo
            ? t('photoSending')
            : 'error' in photo
              ? t(`photoErrors.${photo.error}`)
              : t('photoAdded')}{' '}
          <LinkButton type="button" onClick={() => putPhoto(undefined)}>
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
