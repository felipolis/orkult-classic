'use client';

import {
  ALBUM_PHOTO_TYPES,
  MAX_ALBUM_PHOTO_BYTES,
  PHOTOS_AT_ONCE,
} from '@orkult/contracts/media-rules';
import { ErrorText, LinkButton, SmallButton } from '@orkult/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import type { UploadError, UploadInto } from './actions.ts';
import { sendPhoto } from './send-photo.ts';
import styles from './upload-form.module.css';

type Chosen = {
  key: number;
  file: File;
  /** The photo itself, read in the browser, before anything is sent. */
  preview: string;
  state: 'waiting' | 'sending' | UploadError | 'failed';
};

/** Photos going to the bucket at the same time. */
const SENT_TOGETHER = 4;

/**
 * "enviar fotos" (fev/2008): the photos chosen, each with its picture and "remover", then sent
 * together. Each file goes from the browser straight to the bucket, through an address Mídia
 * signed for it alone. Those sent leave the box; one that fails stays, to try again.
 */
export function UploadForm({ into }: { into: UploadInto }) {
  const t = useTranslations('Upload');
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [left, setLeft] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const sending = chosen.some(({ state }) => state === 'sending');

  // The previews still held go with the page.
  const held = useRef(chosen);
  useEffect(() => {
    held.current = chosen;
  }, [chosen]);
  useEffect(
    () => () => {
      for (const { preview } of held.current) URL.revokeObjectURL(preview);
    },
    [],
  );

  function add(event: ChangeEvent<HTMLInputElement>): void {
    const files = [...(event.target.files ?? [])];
    // The same photo may be chosen again after it is removed.
    event.target.value = '';
    const room = PHOTOS_AT_ONCE - chosen.length;
    setLeft(files.length > room);
    setSentCount(0);
    setChosen([
      ...chosen,
      ...files.slice(0, room).map((file) => {
        nextKey.current += 1;
        return {
          key: nextKey.current,
          file,
          preview: URL.createObjectURL(file),
          state: 'waiting' as const,
        };
      }),
    ]);
  }

  function remove({ key, preview }: Chosen): void {
    URL.revokeObjectURL(preview);
    setChosen((all) => all.filter((each) => each.key !== key));
    setLeft(false);
  }

  async function send(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (sending || chosen.length === 0) return;
    setSentCount(0);
    setChosen(chosen.map((each) => ({ ...each, state: 'sending' })));
    const queue = [...chosen];
    const sendNext = async (): Promise<void> => {
      const photo = queue.shift();
      if (!photo) return;
      const answer = await sendPhoto(into, photo.file);
      if ('error' in answer) {
        const { error } = answer;
        setChosen((all) =>
          all.map((each) => (each.key === photo.key ? { ...each, state: error } : each)),
        );
      } else {
        remove(photo);
        setSentCount((count) => count + 1);
      }
      return sendNext();
    };
    await Promise.all(Array.from({ length: SENT_TOGETHER }, sendNext));
    router.refresh();
  }

  return (
    <form id="upload" className={styles.form} onSubmit={send}>
      <p>{t('hint', { megabytes: MAX_ALBUM_PHOTO_BYTES / 1024 / 1024 })}</p>
      <div className={styles.chooser}>
        <input
          ref={picker}
          className={styles.picker}
          type="file"
          accept={ALBUM_PHOTO_TYPES.join(',')}
          multiple
          tabIndex={-1}
          aria-label={t('choose')}
          onChange={add}
        />
        <div>
          <SmallButton
            type="button"
            aria-disabled={sending}
            onClick={() => !sending && picker.current?.click()}
          >
            {t('add')}
          </SmallButton>
        </div>
        <ul className={styles.chosen} aria-label={t('chosen')}>
          {chosen.map((photo) => (
            <li key={photo.key}>
              {/* biome-ignore lint/performance/noImgElement: a file still in the browser. */}
              <img
                className={photo.state === 'sending' ? styles.sending : undefined}
                src={photo.preview}
                alt=""
              />
              <span className={styles.name} title={photo.file.name}>
                {photo.file.name}
              </span>
              {photo.state !== 'waiting' && photo.state !== 'sending' && (
                <ErrorText>{t(`state.${photo.state}`)}</ErrorText>
              )}
              {photo.state === 'sending' ? (
                <span className={styles.wait}>{t('sending')}</span>
              ) : (
                <LinkButton
                  type="button"
                  aria-label={t('removeOne', { name: photo.file.name })}
                  onClick={() => remove(photo)}
                >
                  {t('remove')}
                </LinkButton>
              )}
            </li>
          ))}
        </ul>
        <p>{t('left', { count: PHOTOS_AT_ONCE - chosen.length })}</p>
        {left && <ErrorText>{t('tooManyAtOnce', { count: PHOTOS_AT_ONCE })}</ErrorText>}
        <div className={styles.send}>
          <SmallButton aria-disabled={sending || chosen.length === 0}>
            {t(sending ? 'sending' : 'send')}
          </SmallButton>
          <span role="status">{sentCount > 0 && t('sent', { count: sentCount })}</span>
        </div>
      </div>
    </form>
  );
}
