'use client';

import { LinkButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { reportRequest } from './actions.ts';

/** "denunciar spam" beside "sim" and "não" of a friend request; the staff get it, so it asks. */
export function ReportRequest() {
  const t = useTranslations('Spam');
  return (
    <LinkButton
      formAction={reportRequest}
      onClick={(event) => {
        if (!window.confirm(t('confirmRequest'))) event.preventDefault();
      }}
    >
      {t('report')}
    </LinkButton>
  );
}
