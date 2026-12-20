'use client';

import { SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { settingsLink } from '../updates/links.ts';
import { type UnsubscribeState, unsubscribe } from './unsubscribe-actions.ts';
import styles from './unsubscribe-form.module.css';

/**
 * A button, not the link itself: programs that open every link of an e-mail to check it would
 * otherwise turn the e-mails off without anyone asking.
 */
export function UnsubscribeForm({ token }: { token: string }) {
  const t = useTranslations('Unsubscribe');
  const kinds = useTranslations('Settings.email');
  const [state, send, sending] = useActionState<UnsubscribeState, FormData>(unsubscribe, {});

  switch (state.done) {
    case 'kind':
      return (
        <p className={styles.done} role="status">
          {t('turnedOff', { kind: kinds(state.label) })}{' '}
          {t.rich('change', {
            settings: (text) => <a href={settingsLink('notifications')}>{text}</a>,
          })}
        </p>
      );
    case 'address':
      return (
        <p className={styles.done} role="status">
          {t('blocked')}
        </p>
      );
    case 'invalid':
      return (
        <p className={styles.error} role="alert">
          {t('invalid')}
        </p>
      );
    default:
      return (
        <form action={send} className={styles.form}>
          <input type="hidden" name="t" value={token} />
          <p>{t('explanation')}</p>
          <SmallButton disabled={sending}>{t('submit')}</SmallButton>
        </form>
      );
  }
}
