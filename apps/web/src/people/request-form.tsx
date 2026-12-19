'use client';

import { MAX_REQUEST_MESSAGE_LENGTH } from '@orkult/contracts/people-rules';
import { ErrorText, FieldRow, FormRows, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useEffect, useRef, useState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { requestFriendship } from './actions.ts';
import styles from './request-form.module.css';

type RequestFormProps = { uid: string; firstName: string; cancelHref: string };

/** "Adicionar amigo": a short message so the other person knows who is asking. */
export function RequestForm({ uid, firstName, cancelHref }: RequestFormProps) {
  const t = useTranslations('RequestForm');
  const [state, send, sending] = useActionState(requestFriendship, {});
  const [length, setLength] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  // What was typed before the page finished loading counts too.
  useEffect(() => setLength(box.current?.value.length ?? 0), []);

  return (
    <SendOnce send={send} sending={sending}>
      <input type="hidden" name="uid" value={uid} />
      {state.error && <ErrorText>{t(`errors.${state.error}` as 'errors.invalid')}</ErrorText>}
      <FormRows
        buttons={
          <>
            <SmallButton aria-disabled={sending}>{t('send')}</SmallButton>
            <a className={styles.cancel} href={cancelHref}>
              {t('cancel')}
            </a>
          </>
        }
      >
        <FieldRow label={t('message')} htmlFor="message">
          <div className={styles.message}>
            <p>{t('explanation', { name: firstName, max: MAX_REQUEST_MESSAGE_LENGTH })}</p>
            <textarea
              id="message"
              name="message"
              rows={3}
              maxLength={MAX_REQUEST_MESSAGE_LENGTH}
              placeholder={t('placeholder')}
              onChange={(event) => setLength(event.target.value.length)}
              ref={box}
            />
            <p className={styles.counter}>
              {t.rich('counter', { count: length, b: (n) => <b>{n}</b> })}
            </p>
          </div>
        </FieldRow>
      </FormRows>
    </SendOnce>
  );
}
