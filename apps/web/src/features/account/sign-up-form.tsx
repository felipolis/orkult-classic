'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { AccountForm } from './account-form.tsx';
import { signUp } from './actions.ts';
import { EmailRow } from './email-row.tsx';
import { EmailSent } from './email-sent.tsx';
import { NewPasswordRows } from './new-password-rows.tsx';

export function SignUpForm() {
  const t = useTranslations('Join');
  const [state, send, sending] = useActionState(signUp, {});

  if (state.done) return <EmailSent to={state.email}>{t('sent')}</EmailSent>;
  return (
    <AccountForm
      explanation={t('explanation')}
      error={state.error}
      submit={t('submit')}
      send={send}
      sending={sending}
    >
      <EmailRow typed={state.email} />
      <NewPasswordRows />
    </AccountForm>
  );
}
