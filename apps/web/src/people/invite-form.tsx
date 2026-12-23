'use client';

import { INVITATIONS_PER_DAY, MAX_INVITATION_MESSAGE_LENGTH } from '@orkult/contracts/people-rules';
import { ErrorText, FieldRow, FormRows, SendOnce, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { inviteMany } from './actions.ts';
import styles from './request-form.module.css';

/** The addresses, apart by commas, spaces or lines, and what goes with every invitation. */
export function InviteForm() {
  const t = useTranslations('InviteForm');
  const [state, send, sending] = useActionState(inviteMany, {});
  return (
    <SendOnce send={send} sending={sending}>
      {state.wrong && <ErrorText>{t('wrong', { addresses: state.wrong.join(', ') })}</ErrorText>}
      {state.error && <ErrorText>{t(state.error, { most: INVITATIONS_PER_DAY })}</ErrorText>}
      {state.sent !== undefined && (
        <p role="status" className={styles.sent}>
          {t(state.left ? 'someSent' : 'sent', { count: state.sent, left: state.left ?? 0 })}
        </p>
      )}
      <FormRows buttons={<SmallButton aria-disabled={sending}>{t('send')}</SmallButton>}>
        <FieldRow label={t('emails')} htmlFor="emails">
          <div className={styles.message}>
            <textarea
              id="emails"
              name="emails"
              rows={5}
              defaultValue={state.emails}
              aria-describedby="emails-hint"
              required
            />
            <p id="emails-hint">{t('emailsHint', { most: INVITATIONS_PER_DAY })}</p>
          </div>
        </FieldRow>
        <FieldRow label={t('message')} htmlFor="message">
          <div className={styles.message}>
            <textarea
              id="message"
              name="message"
              rows={4}
              maxLength={MAX_INVITATION_MESSAGE_LENGTH}
              defaultValue={state.message}
              aria-describedby="message-hint"
            />
            <p id="message-hint">{t('messageHint')}</p>
          </div>
        </FieldRow>
      </FormRows>
    </SendOnce>
  );
}
