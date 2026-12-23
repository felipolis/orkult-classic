'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { AccountForm } from './account-form.tsx';
import { resetPassword } from './actions.ts';
import { NewPasswordRows } from './new-password-rows.tsx';
import { WhatNext } from './what-next.tsx';

export function NewPasswordForm({ token }: { token: string }) {
  const t = useTranslations('NewPassword');
  const [state, send, sending] = useActionState(resetPassword, {});

  if (state.done) return <WhatNext said={t('done')} next={t('logIn')} href="/" />;
  if (state.error === 'oldLink') {
    return <WhatNext error="oldLink" next={t('askAgain')} href="/recover-password" />;
  }
  return (
    <AccountForm
      explanation={t('explanation')}
      error={state.error}
      submit={t('submit')}
      send={send}
      sending={sending}
      token={token}
    >
      <NewPasswordRows />
    </AccountForm>
  );
}
