'use client';

import { LinkButton, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { countChecked, SelectAll } from '@/components/select-all.tsx';
import { reportSpam } from './actions.ts';
import styles from './report-spam.module.css';

export type SpamKind = 'topic' | 'poll' | 'event';

/** The form of a list. It holds no boxes: those beside the items name it. */
const SPAM_FORM = 'report-spam';

/** The box beside a topic, poll or event of a list. */
export function SpamBox({ id, label }: { id: string; label: string }) {
  return <input type="checkbox" form={SPAM_FORM} name="id" value={id} aria-label={label} />;
}

type SpamProps = { kind: SpamKind; communityId: string };

/** "Selecionar: Todos, Nenhum" and "denunciar spam" for the ones checked (Help 16609, 2008). */
export function ReportSelected({ kind, communityId }: SpamProps) {
  const t = useTranslations('ReportSpam');
  return (
    <form
      id={SPAM_FORM}
      action={reportSpam}
      className={styles.selected}
      onSubmit={(event) => {
        const count = countChecked(SPAM_FORM);
        if (count === 0 || !window.confirm(t('confirm', { count }))) event.preventDefault();
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="cmm" value={communityId} />
      <SelectAll form={SPAM_FORM} />
      <SmallButton>{t('report')}</SmallButton>
    </form>
  );
}

/** "denunciar spam" under one topic, poll or event. */
export function ReportThis({ kind, communityId, id }: SpamProps & { id: string }) {
  const t = useTranslations('ReportSpam');
  return (
    <form
      action={reportSpam}
      onSubmit={(event) => {
        if (!window.confirm(t('confirm', { count: 1 }))) event.preventDefault();
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="cmm" value={communityId} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="from" value="page" />
      <LinkButton>{t('report')}</LinkButton>
    </form>
  );
}
