'use client';

import { MAX_FEEDS } from '@orkult/contracts/people-rules';
import { ErrorText, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { type AddFeedState, addFeed } from './actions.ts';
import styles from './feeds.module.css';

/** The "URL" box of the Help of June 2008; Perfil reads the feed before it is added. */
export function AddFeedForm({ full }: { full: boolean }) {
  const t = useTranslations('Feeds');
  const [state, add, adding] = useActionState<AddFeedState, FormData>(addFeed, {});

  return (
    <form action={add} className={styles.add}>
      <label htmlFor="url">{t('url')}</label>
      <input
        id="url"
        name="url"
        type="url"
        required
        maxLength={2000}
        placeholder="http://"
        defaultValue={state.url}
        disabled={full}
      />
      <SmallButton disabled={adding || full}>{t('add')}</SmallButton>
      {state.error && (
        <div className={styles.error}>
          <ErrorText>{t(`errors.${state.error}`, { most: MAX_FEEDS })}</ErrorText>
        </div>
      )}
    </form>
  );
}
