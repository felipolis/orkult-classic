'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { AccountForm } from './account-form.tsx';
import { requestPasswordReset } from './actions.ts';
import { EmailRow } from './email-row.tsx';
import { EmailSent } from './email-sent.tsx';

export function RecoverPasswordForm() {
  const t = useTranslations('RecoverPassword');
  const [state, send, sending] = useActionState(requestPasswordReset, {});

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
    </AccountForm>
  );
}
