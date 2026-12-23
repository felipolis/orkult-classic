'use client';

import { SendOnce, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { contactEmailLink } from '@/features/profile/links.ts';
import { confirmContactEmail } from './contact-actions.ts';
import { WhatNext } from './what-next.tsx';

/** The last step of a new main e-mail, for whoever is signed in and asked for it. */
export function ConfirmContactForm({ token }: { token: string }) {
  const t = useTranslations('ContactEmail');
  const [state, send, sending] = useActionState(confirmContactEmail, {});
  if (state.done) return <WhatNext said={t('confirmed')} next={t('home')} href="/home" />;
  if (state.error) {
    return <WhatNext error={state.error} next={t('askAgain')} href={contactEmailLink(true)} />;
  }
  return (
    <SendOnce send={send} sending={sending}>
      <p>{t('confirmNote')}</p>
      <input type="hidden" name="token" value={token} />
      <p>
        <SmallButton aria-disabled={sending}>{t('confirm')}</SmallButton>
      </p>
    </SendOnce>
  );
}
