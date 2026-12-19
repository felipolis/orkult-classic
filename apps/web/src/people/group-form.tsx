'use client';

import { MAX_GROUP_NAME_LENGTH } from '@orkult/contracts/people-rules';
import { ErrorText, SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import { createGroup, renameGroup } from './actions.ts';
import styles from './group-form.module.css';

type GroupFormProps = {
  /** The group to rename; without one, a new group. */
  groupId?: string;
  name?: string;
};

/** The name of a group: a new one, or a new name for one that exists. */
export function GroupForm({ groupId, name }: GroupFormProps) {
  const t = useTranslations('Groups');
  const [state, send, sending] = useActionState(groupId ? renameGroup : createGroup, {});
  return (
    <SendOnce className={styles.form} send={send} sending={sending} key={JSON.stringify(state)}>
      {groupId && (
        <>
          <input type="hidden" name="group" value={groupId} />
          <input type="hidden" name="current" value={name} />
        </>
      )}
      <input
        name="name"
        defaultValue={state.done ? '' : name}
        maxLength={MAX_GROUP_NAME_LENGTH}
        aria-label={t('name')}
        placeholder={groupId ? undefined : t('name')}
        required
      />
      <SmallButton aria-disabled={sending}>{t(groupId ? 'save' : 'add')}</SmallButton>
      {state.error && <ErrorText>{t(`errors.${state.error}` as 'errors.invalid')}</ErrorText>}
    </SendOnce>
  );
}
