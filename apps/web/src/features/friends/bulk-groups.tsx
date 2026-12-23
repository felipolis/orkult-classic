'use client';

import { SmallButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';
import { SelectAll } from '@/components/select-all.tsx';
import { addToGroup } from './actions.ts';
import styles from './bulk-groups.module.css';

type BulkGroupsProps = {
  /** The id the boxes beside the friends name as their form. */
  id: string;
  groups: { groupId: string; name: string }[];
  page: number;
  /** The group the list shows, to come back to it. */
  group: string | undefined;
};

/** The box beside each friend, and "add to group" in the actions menu (Help, March 2008). */
export function BulkGroups({ id, groups, page, group }: BulkGroupsProps) {
  const t = useTranslations('Friends');

  return (
    <form id={id} action={addToGroup} className={styles.actions}>
      <input type="hidden" name="page" value={page} />
      {group && <input type="hidden" name="back" value={group} />}
      <SelectAll form={id} />
      <select name="group" aria-label={t('actions')} defaultValue="" required>
        <option value="" disabled>
          {t('actions')}
        </option>
        <optgroup label={t('addToGroup')}>
          {groups.map(({ groupId, name }) => (
            <option key={groupId} value={groupId}>
              {name}
            </option>
          ))}
        </optgroup>
      </select>
      <SmallButton>{t('apply')}</SmallButton>
    </form>
  );
}
