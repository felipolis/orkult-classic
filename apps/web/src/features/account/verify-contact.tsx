'use client';

import { LinkButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { contactEmailLink } from '@/features/profile/links.ts';
import { changeContactEmail } from './contact-actions.ts';
import styles from './contact-email.module.css';
import { FormError } from './form-error.tsx';

/**
 * "verify this email address", at the top of the home page until it is done (Help, October 2008):
 * it sends the link again, and "editar" changes or gives up the address.
 */
export function VerifyContact({ email }: { email: string }) {
  const t = useTranslations('ContactEmail');
  const [state, send, sending] = useActionState(changeContactEmail, {});
  return (
    <div className={styles.notice}>
      <p>{t('notVerified', { email })}</p>
      <FormError error={state.error} />
      <div className={styles.actions}>
        {state.done ? (
          <span role="status">{t('sentAgain')}</span>
        ) : (
          <form action={send}>
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="back" value="here" />
            <LinkButton aria-disabled={sending}>{t('verify')}</LinkButton>
          </form>
        )}
        <a href={contactEmailLink(true)}>{t('edit')}</a>
      </div>
    </div>
  );
}
