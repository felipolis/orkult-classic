'use client';

import type { CallError, Calls } from '@orkult/app-sdk/protocol';
import { MAX_MESSAGE_LENGTH } from '@orkult/contracts/message-rules';
import { LinkButton, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { messageRecipients, sendAppMessage } from './bridge-actions.ts';
import styles from './message-box.module.css';

/** What the app asked to send, and how to answer it once the person decides. */
export type MessageAsked = Calls['sendMessage']['args'] & {
  token: string;
  answer(answer: { result: 'sent' | 'cancelled' } | { error: CallError }): void;
};

type MessageBoxProps = { asked: MessageAsked; appTitle: string };

/**
 * The box of requestSendMessage: the page's own, never the app's. The person sees who gets the
 * message, may change what it says, and sends it or not.
 */
export function MessageBox({ asked, appTitle }: MessageBoxProps) {
  const t = useTranslations('AppMessage');
  const dialog = useRef<HTMLDialogElement>(null);
  const [recipients, setRecipients] = useState<{ userId: string; name: string }[]>();
  const [body, setBody] = useState(asked.body.slice(0, MAX_MESSAGE_LENGTH));
  const [problem, setProblem] = useState<CallError>();
  const [sending, setSending] = useState(false);
  // One key for this message, the same on every try of "enviar".
  const [sendKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    dialog.current?.showModal();
    void messageRecipients(asked.token, asked.recipientIds).then(
      (answer) => ('error' in answer ? asked.answer(answer) : setRecipients(answer.result)),
      () => asked.answer({ error: 'unavailable' }),
    );
  }, [asked]);

  async function send(): Promise<void> {
    setSending(true);
    setProblem(undefined);
    try {
      const answer = await sendAppMessage({
        token: asked.token,
        recipientIds: asked.recipientIds,
        title: asked.title,
        body,
        sendKey,
      });
      if ('error' in answer) {
        // Over the day's limit, or no longer friends: nothing more this box can do.
        if (answer.error !== 'unavailable' && answer.error !== 'wait') asked.answer(answer);
        else setProblem(answer.error);
      } else {
        asked.answer({ result: 'sent' });
      }
    } catch {
      setProblem('unavailable');
    } finally {
      setSending(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="app-message-title"
      onCancel={() => asked.answer({ result: 'cancelled' })}
    >
      <h2 id="app-message-title" className={styles.title}>
        {t('title')}
      </h2>
      <p className={styles.note}>{t('note', { app: appTitle })}</p>
      <dl className={styles.fields}>
        <dt>{t('to')}</dt>
        <dd>{recipients ? recipients.map(({ name }) => name).join(', ') : t('loading')}</dd>
        <dt>{t('subject')}</dt>
        <dd className={styles.subject}>{asked.title}</dd>
      </dl>
      <label className={styles.label} htmlFor="app-message-body">
        {t('body')}
      </label>
      <textarea
        id="app-message-body"
        className={styles.body}
        value={body}
        maxLength={MAX_MESSAGE_LENGTH}
        rows={6}
        onChange={(event) => setBody(event.target.value)}
      />
      {problem && <p className={styles.problem}>{t(problem === 'wait' ? 'wait' : 'failed')}</p>}
      <div className={styles.actions}>
        <SmallButton
          type="button"
          disabled={!recipients || !body.trim() || sending}
          onClick={() => void send()}
        >
          {t('send')}
        </SmallButton>
        <LinkButton type="button" onClick={() => asked.answer({ result: 'cancelled' })}>
          {t('cancel')}
        </LinkButton>
      </div>
    </dialog>
  );
}
