'use client';

import { MAX_SHARE_MESSAGE_LENGTH } from '@orkult/contracts/media-rules';
import { ErrorText, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { shareAlbum } from './actions.ts';
import styles from './share-form.module.css';

type ShareFormProps = { albumId: string; from: string; greeting: string };

/**
 * "Convidar pessoas" (dez/2008): de, para and a message already written, which the owner may
 * change. The subject is always ours [inferred: 2008 let it be typed, but an address outside
 * Orkult would read a stranger's words as ours].
 */
export function ShareForm({ albumId, from, greeting }: ShareFormProps) {
  const t = useTranslations('ShareAlbum');
  const [state, send, sending] = useActionState(shareAlbum, {});
  return (
    <SendOnce
      className={styles.form}
      send={send}
      sending={sending}
      key={state.done ? 'sent' : 'form'}
    >
      <input type="hidden" name="aid" value={albumId} />
      <span className={styles.label}>{t('from')}</span>
      <span>{from}</span>
      <label htmlFor="share-to">{t('to')}</label>
      <textarea
        id="share-to"
        name="addresses"
        rows={2}
        defaultValue={state.typed?.addresses}
        placeholder={t('toHint')}
        required
      />
      <label htmlFor="share-message">{t('message')}</label>
      <textarea
        id="share-message"
        name="message"
        rows={7}
        maxLength={MAX_SHARE_MESSAGE_LENGTH}
        defaultValue={state.typed?.message ?? greeting}
      />
      <span />
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('send')}</SmallButton>
        {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
        {state.done && <p className={styles.done}>{t('sent')}</p>}
      </div>
    </SendOnce>
  );
}
