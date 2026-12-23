'use client';

import { MAX_EMAIL_LENGTH } from '@orkult/contracts/account-rules';
import { LinkButton, SendOnce, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { contactEmailLink } from '@/features/profile/links.ts';
import { changeContactEmail } from './contact-actions.ts';
import styles from './contact-email.module.css';
import { FormError } from './form-error.tsx';

type ContactEmailProps = {
  /** Where the notices go now. */
  address: string;
  /** Waiting for its link to be opened. */
  pending: string | undefined;
  editing: boolean;
};

/**
 * "e-mail principal" of the contact tab, with "editar" below it (Help, March 2008). Changing it
 * never changes the login.
 */
export function ContactEmail({ address, pending, editing }: ContactEmailProps) {
  const t = useTranslations('ContactEmail');
  const [state, send, sending] = useActionState(changeContactEmail, {});
  return (
    <section id="contact-email" className={styles.box}>
      <h2 className={styles.label}>{t('primary')}</h2>
      <div className={styles.value}>
        <p>{address}</p>
        {editing ? (
          <SendOnce className={styles.form} send={send} sending={sending}>
            <FormError error={state.error} />
            <input
              type="email"
              name="email"
              aria-label={t('new')}
              maxLength={MAX_EMAIL_LENGTH}
              defaultValue={state.email ?? pending ?? address}
              required
            />
            <SmallButton aria-disabled={sending}>{t('update')}</SmallButton>
            <a href={contactEmailLink()}>{t('cancel')}</a>
          </SendOnce>
        ) : (
          <p>
            <a href={contactEmailLink(true)}>{t('edit')}</a>
          </p>
        )}
        {pending && !editing && (
          <div className={styles.waiting}>
            <p>{t('waiting', { email: pending })}</p>
            {/* Going back to the address in use gives the change up. */}
            <form action={send}>
              <input type="hidden" name="email" value={address} />
              <LinkButton>{t('giveUp')}</LinkButton>
            </form>
          </div>
        )}
        <p className={styles.hint}>{t('hint')}</p>
      </div>
    </section>
  );
}
