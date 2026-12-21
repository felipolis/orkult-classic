'use client';

import {
  ALBUM_PHOTO_TYPES,
  MAX_ALBUM_PHOTO_BYTES,
  PHOTOS_AT_ONCE,
} from '@orkult/contracts/media-rules';
import { ErrorText, SmallButton } from '@orkult/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import type { UploadError, UploadInto } from './actions.ts';
import { sendPhoto } from './send-photo.ts';
import styles from './upload-form.module.css';

type Sent = { name: string; state: 'sending' | 'sent' | UploadError | 'failed' };

const STATE_STYLES: Partial<Record<Sent['state'], string>> = {
  sending: styles.sending,
  sent: styles.done,
};

/**
 * "Adicionar mais fotos": up to 20 at once. Each file goes from the browser straight to the
 * bucket, through an address Mídia signed for it alone, and Mídia is told once it is there.
 */
export function UploadForm({ into }: { into: UploadInto }) {
  const t = useTranslations('Upload');
  const router = useRouter();
  const [sent, setSent] = useState<Sent[]>([]);
  const [tooMany, setTooMany] = useState(false);
  const sending = sent.some(({ state }) => state === 'sending');

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const input = event.currentTarget.elements.namedItem('photos') as HTMLInputElement;
    const files = [...(input.files ?? [])];
    setTooMany(files.length > PHOTOS_AT_ONCE);
    if (files.length === 0 || files.length > PHOTOS_AT_ONCE) return;
    setSent(files.map(({ name }) => ({ name, state: 'sending' })));
    const mark = (index: number, state: Sent['state']) =>
      setSent((all) => all.map((each, at) => (at === index ? { ...each, state } : each)));

    await Promise.all(
      files.map(async (file, index) => {
        const sent = await sendPhoto(into, file);
        mark(index, 'error' in sent ? sent.error : 'sent');
      }),
    );
    input.value = '';
    router.refresh();
  }

  return (
    <form id="upload" className={styles.form} onSubmit={send}>
      <p className={styles.hint}>
        {t('hint', { count: PHOTOS_AT_ONCE, megabytes: MAX_ALBUM_PHOTO_BYTES / 1024 / 1024 })}
      </p>
      <div className={styles.row}>
        <input
          name="photos"
          type="file"
          accept={ALBUM_PHOTO_TYPES.join(',')}
          multiple
          aria-label={t('choose')}
        />
        <SmallButton aria-disabled={sending}>{t(sending ? 'sending' : 'send')}</SmallButton>
      </div>
      {tooMany && <ErrorText>{t('tooManyAtOnce', { count: PHOTOS_AT_ONCE })}</ErrorText>}
      {sent.length > 0 && (
        <ul className={styles.list} aria-live="polite">
          {sent.map(({ name, state }, index) => (
            // The same name may come twice; the place in the list does not change while sent.
            <li key={index} className={STATE_STYLES[state] ?? styles.error}>
              {name}: {t(`state.${state}`)}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
