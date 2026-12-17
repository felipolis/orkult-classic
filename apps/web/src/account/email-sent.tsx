import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

type EmailSentProps = { to: string | undefined; children: ReactNode };

/** What to do now that an e-mail is on its way. */
export function EmailSent({ to, children }: EmailSentProps) {
  const t = useTranslations('EmailSent');
  return (
    <>
      <p role="status">{t.rich('to', { email: to ?? '', b: (text) => <b>{text}</b> })}</p>
      <p>{children}</p>
      <p>{t('notArrived')}</p>
    </>
  );
}
