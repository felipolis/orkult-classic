'use client';

import { MAX_STATUS_LENGTH } from '@orkult/contracts/people-rules';
import type { Status } from '@orkult/contracts/profiles';
import { ErrorText, SmallButton, SmallButtonLink } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { FormattedHtml } from '../formatting/formatted-html.tsx';
import { type StatusFormState, setStatus } from './actions.ts';
import styles from './status-line.module.css';

type StatusLineProps = {
  status: Status | undefined;
  /** The owner's own profile: the line can be written in. */
  own: boolean;
  /** Opened by the link, for a browser without JavaScript. */
  editing: boolean;
};

/** "Defina seu status aqui": the line under the name, which its owner writes in place. */
export function StatusLine({ status, own, editing: startEditing }: StatusLineProps) {
  const t = useTranslations('Status');
  const [editing, setEditing] = useState(startEditing);
  const [state, send, sending] = useActionState<StatusFormState, FormData>(setStatus, {});

  if (!own) {
    return status ? (
      <p className={styles.line}>
        <FormattedHtml html={status.html} inline />
      </p>
    ) : null;
  }
  if (!editing && !state.error) {
    return (
      <div className={styles.line}>
        {status ? (
          <FormattedHtml html={status.html} inline />
        ) : (
          <span className={styles.empty}>{t('empty')}</span>
        )}
        <SmallButtonLink
          href="/profile?status=edit"
          onClick={(event) => {
            event.preventDefault();
            setEditing(true);
          }}
        >
          {t('edit')}
        </SmallButtonLink>
      </div>
    );
  }
  return (
    <form action={send} className={styles.form}>
      <input
        name="text"
        aria-label={t('label')}
        defaultValue={state.typed ?? status?.text}
        maxLength={MAX_STATUS_LENGTH}
        // biome-ignore lint/a11y/noAutofocus: the person just asked to write here.
        autoFocus
      />
      <SmallButton type="submit" disabled={sending}>
        {t('save')}
      </SmallButton>
      <SmallButtonLink
        href="/profile"
        onClick={(event) => {
          event.preventDefault();
          setEditing(false);
        }}
      >
        {t('cancel')}
      </SmallButtonLink>
      {state.error && <ErrorText>{t('tooLong', { most: MAX_STATUS_LENGTH })}</ErrorText>}
    </form>
  );
}
