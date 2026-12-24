'use client';

import { MAX_MESSAGE_LENGTH, MAX_SUBJECT_LENGTH } from '@orkult/contracts/message-rules';
import { FieldRow, FormRows, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useAwake, useOnAwake } from '@/lib/awake.ts';
import { type Denial, type Recipient, sendMessage } from './actions.ts';
import { messagesLink } from './links.ts';
import styles from './message-form.module.css';

/** While Kafka or a service is away, the same message is sent again after these waits, then given up. */
const RETRY_AFTER_S = [1, 2, 4, 8, 15, 30];

type Problem = { denial: Denial } | { waitSeconds: number } | { notNow: true } | { noOne: true };

type Choice = { id: string; name: string };

type MessageFormProps =
  | {
      /** Chosen before the box opened: a profile's "enviar mensagem", a reply, a community. */
      fixed: { recipient: Recipient; label: string };
      subject?: string;
    }
  | {
      /** "para": one of one's friends or groups of friends, as the help of 2008 describes. */
      friends: Choice[];
      groups: Choice[];
      subject?: string;
    };

/**
 * "escrever": whom it goes to, "assunto" and "mensagem". Each text gets its own key: sent many
 * times, by a double click or after a fall, it is sent once.
 */
export function MessageForm(props: MessageFormProps) {
  const t = useTranslations('MessageForm');
  const router = useRouter();
  const awake = useAwake();
  const [to, setTo] = useState<Recipient | undefined>(
    'fixed' in props ? props.fixed.recipient : undefined,
  );
  const [subject, setSubject] = useState(props.subject ?? '');
  const [body, setBody] = useState('');
  const sendKey = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem>();

  /** Another recipient or another text is another message. */
  function changed() {
    sendKey.current = crypto.randomUUID();
    setProblem(undefined);
  }

  function choose(chosen: string) {
    const [kind, id] = chosen.split(':');
    setTo((kind === 'person' || kind === 'group') && id ? { kind, id } : undefined);
    changed();
  }

  const toField = useOnAwake<HTMLSelectElement>(({ value }) => choose(value));
  const subjectField = useOnAwake<HTMLInputElement>(({ value }) => setSubject(value));
  const bodyField = useOnAwake<HTMLTextAreaElement>(({ value }) => setBody(value));

  async function send() {
    if (sending) return;
    if (!to) {
      setProblem({ noOne: true });
      return;
    }
    setSending(true);
    setProblem(undefined);
    try {
      const draft = { to, subject, body, sendKey: sendKey.current };
      for (const wait of [0, ...RETRY_AFTER_S]) {
        if (wait > 0) await new Promise((done) => setTimeout(done, wait * 1_000));
        const result = await sendMessage(draft);
        if ('tryAgain' in result) continue;
        if ('sent' in result) router.push(messagesLink('sent', { sent: '1' }));
        else setProblem(result);
        return;
      }
      setProblem({ notNow: true });
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <FormRows
        buttons={
          <>
            <SmallButton disabled={!awake} aria-disabled={sending}>
              {t('send')}
            </SmallButton>
            <SmallButtonLink href={messagesLink()}>{t('cancel')}</SmallButtonLink>
            <span className={styles.status} aria-live="polite">
              {sending ? t('sending') : ''}
            </span>
          </>
        }
      >
        <FieldRow label={t('to')} htmlFor="message-to">
          {'fixed' in props ? (
            <output id="message-to" className={styles.fixed}>
              {props.fixed.label}
            </output>
          ) : (
            <select
              ref={toField}
              id="message-to"
              className={styles.to}
              data-size="wide"
              value={to ? `${to.kind}:${to.id}` : ''}
              onChange={(event) => choose(event.target.value)}
            >
              <option value="">{t('choose')}</option>
              {props.groups.length > 0 && (
                <optgroup label={t('groups')}>
                  {props.groups.map(({ id, name }) => (
                    <option key={id} value={`group:${id}`}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              )}
              {props.friends.length > 0 && (
                <optgroup label={t('friends')}>
                  {props.friends.map(({ id, name }) => (
                    <option key={id} value={`person:${id}`}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          )}
        </FieldRow>
        <FieldRow label={t('subject')} htmlFor="message-subject">
          <input
            ref={subjectField}
            id="message-subject"
            className={styles.subject}
            data-size="wide"
            value={subject}
            maxLength={MAX_SUBJECT_LENGTH}
            onChange={(event) => {
              setSubject(event.target.value);
              changed();
            }}
          />
        </FieldRow>
        <FieldRow label={t('body')} htmlFor="message-body">
          <div className={styles.bodyField}>
            <textarea
              ref={bodyField}
              id="message-body"
              className={styles.body}
              value={body}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(event) => {
                setBody(event.target.value);
                changed();
              }}
            />
            <span className={styles.count}>
              {t('left', { count: MAX_MESSAGE_LENGTH - body.length })}
            </span>
          </div>
        </FieldRow>
      </FormRows>
      {problem && (
        <p className={styles.problem} role="alert">
          {'denial' in problem
            ? t(`denials.${problem.denial}`, { max: MAX_MESSAGE_LENGTH })
            : 'waitSeconds' in problem
              ? t('wait', { minutes: Math.max(1, Math.ceil(problem.waitSeconds / 60)) })
              : 'noOne' in problem
                ? t('noOne')
                : t('notNow')}
        </p>
      )}
    </form>
  );
}
