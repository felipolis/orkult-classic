'use client';

import { MAX_EMAIL_LENGTH } from '@orkult/contracts/account-rules';
import { ErrorText, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { askValidation } from './actions.ts';
import styles from './validation-form.module.css';

type ValidationFormProps = { communityId: string; domain: string; hours: number };

/**
 * "validated - email validation required" (jun/2008): the address at the community's domain,
 * where the link to join goes [the wording is inferred].
 */
export function ValidationForm({ communityId, domain, hours }: ValidationFormProps) {
  const t = useTranslations('Validation');
  const [state, send, sending] = useActionState(askValidation, {});

  if (state.sentTo) {
    return <p className={styles.sent}>{t('sent', { address: state.sentTo, hours })}</p>;
  }
  return (
    <SendOnce className={styles.form} send={send} sending={sending}>
      <input type="hidden" name="cmm" value={communityId} />
      <p>{t('explain', { domain })}</p>
      <label className={styles.field}>
        {t('address', { domain })}
        <input
          type="email"
          name="address"
          autoComplete="off"
          maxLength={MAX_EMAIL_LENGTH}
          placeholder={t('example', { domain })}
          required
        />
      </label>
      <div className={styles.buttons}>
        <SmallButton aria-disabled={sending}>{t('send')}</SmallButton>
        {state.error && <ErrorText>{t(`errors.${state.error}`, { domain })}</ErrorText>}
      </div>
    </SendOnce>
  );
}
