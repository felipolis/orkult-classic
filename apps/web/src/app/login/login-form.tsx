'use client';

import { SmallLogo } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { logIn } from '../../account/actions.ts';
import { FormError } from '../../account/form-error.tsx';
import { SendOnce } from '../../forms/send-once.tsx';
import styles from './login-page.module.css';

export function LoginForm() {
  const t = useTranslations('Login');
  const [state, send, sending] = useActionState(logIn, {});

  return (
    <SendOnce className={styles.signIn} send={send} sending={sending}>
      <h2>
        {t('signInWith')}
        <span>{t.rich('account', { b: (text) => <b>{text}</b>, logo: () => <SmallLogo /> })}</span>
      </h2>
      <div className={styles.fields}>
        <label htmlFor="email">{t('email')}</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          required
          // biome-ignore lint/a11y/noAutofocus: the page of 2008 also started in this field
          autoFocus
        />
        <label htmlFor="password">{t('password')}</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <FormError error={state.error} until={state.until} />
        <input
          id="remember"
          name="remember"
          type="checkbox"
          key={String(state.remember)}
          defaultChecked={state.remember}
        />
        <div>
          <label htmlFor="remember">{t('remember')}</label>
          <p>
            {t('publicComputers')} [
            <a href="/safety" aria-label={t('whyNot')}>
              ?
            </a>
            ]
          </p>
        </div>
        <button type="submit" aria-disabled={sending}>
          {t('submit')}
        </button>
      </div>
      <a className={styles.forgot} href="/recover-password">
        {t('forgot')}
      </a>
    </SendOnce>
  );
}
