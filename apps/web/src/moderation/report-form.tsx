'use client';

import { MAX_REPORT_DETAILS_LENGTH } from '@orkult/contracts/moderation-rules';
import { Reason } from '@orkult/contracts/reports';
import { ErrorText, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { type ReportFormState, sendReport } from './actions.ts';
import type { ReportedKind } from './reasons.ts';
import styles from './report-form.module.css';

type ReportFormProps = {
  kind: ReportedKind;
  id: string;
  /** Each reason with its words for this kind, as the page read them. */
  reasons: { reason: Reason; label: string }[];
  back: string;
};

/**
 * The reasons as radio buttons, "outro (dê detalhes a seguir)" and the details below, and
 * "enviar", as the form of 2006 shows them [reported]. Its words for 2008 are inferred.
 */
export function ReportForm({ kind, id, reasons, back }: ReportFormProps) {
  const t = useTranslations('Report');
  const [state, send, sending] = useActionState<ReportFormState, FormData>(sendReport, {});
  return (
    <form action={send} className={styles.form}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <fieldset>
        <legend>{t(`legend.${kind}`)}</legend>
        {reasons.map(({ reason, label }) => (
          <label key={reason}>
            <input type="radio" name="reason" value={reason} required />
            <span>
              {label}
              {reason === Reason.REASON_IMPERSONATION && (
                <span className={styles.hint}>{t('impersonationHint')}</span>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <label className={styles.details}>
        {t('details')}
        <textarea
          name="details"
          rows={4}
          maxLength={MAX_REPORT_DETAILS_LENGTH}
          defaultValue={state.details}
        />
      </label>
      {state.error && <ErrorText>{t(`errors.${state.error}`)}</ErrorText>}
      <p className={styles.note}>{t('secret')}</p>
      <div className={styles.buttons}>
        <SmallButton disabled={sending}>{t('send')}</SmallButton>
        <SmallButtonLink href={back}>{t('cancel')}</SmallButtonLink>
      </div>
    </form>
  );
}
