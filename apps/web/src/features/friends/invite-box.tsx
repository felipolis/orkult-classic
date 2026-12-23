'use client';

import { Frame, SendOnce, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { inviteLink } from '@/features/people/links.ts';
import { invite } from './actions.ts';
import styles from './invite-box.module.css';

/** "convidar amigos": an e-mail with a link to join, at most a few a day. */
export function InviteBox() {
  const t = useTranslations('InviteBox');
  const [state, send, sending] = useActionState(invite, {});
  return (
    <Frame title={t('title')}>
      <SendOnce send={send} sending={sending} key={JSON.stringify(state)}>
        <div className={styles.box}>
          <input
            type="email"
            name="email"
            placeholder={t('email')}
            aria-label={t('email')}
            autoComplete="off"
            required
          />
          <div className={styles.buttons}>
            <SmallButton aria-disabled={sending}>{t('send')}</SmallButton>
            <a href={inviteLink}>{t('more')}</a>
          </div>
          {state.done && <p role="status">{t('sent')}</p>}
          {state.error && (
            <p role="alert" className={styles.error}>
              {t(state.error === 'tooManyInvitations' ? 'tooMany' : 'invalid')}
            </p>
          )}
        </div>
      </SendOnce>
    </Frame>
  );
}
