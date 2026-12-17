'use client';

import { MAX_PASSWORD_LENGTH } from '@orkult/contracts/account-rules';
import { FormRow } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { signUpLink } from '../page/links.ts';
import { AccountForm } from './account-form.tsx';
import { confirmSignUp } from './actions.ts';
import { WhatNext } from './what-next.tsx';

/**
 * Asks for the password chosen a moment ago. Only whoever signed up knows it, so a link that
 * a stranger asked for with this address opens nothing.
 */
export function ConfirmForm({ token }: { token: string }) {
  const t = useTranslations('Verify');
  const fields = useTranslations('Fields');
  const [state, send, sending] = useActionState(confirmSignUp, {});

  if (state.error === 'oldLink') {
    return <WhatNext error="oldLink" next={t('signUpAgain')} href={signUpLink} />;
  }
  if (state.error === 'alreadyMember') {
    return <WhatNext error="alreadyMember" next={t('newPassword')} href="/recover-password" />;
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
      <FormRow
        name="password"
        label={fields('password')}
        type="password"
        autoComplete="current-password"
        maxLength={MAX_PASSWORD_LENGTH}
        required
      />
    </AccountForm>
  );
}
