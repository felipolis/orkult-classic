'use client';

import { useTranslations } from 'next-intl';
import { chooseUpdatesGroup } from './actions.ts';
import styles from './group-filter.module.css';

type GroupFilterProps = {
  groups: { id: string; name: string }[];
  chosen?: string;
};

/** "mostrar: todos os amigos": picking a group sends it at once, as the menus of 2008. */
export function GroupFilter({ groups, chosen }: GroupFilterProps) {
  const t = useTranslations('Updates');
  return (
    <form action={chooseUpdatesGroup} className={styles.filter}>
      <label>
        {t('show')}{' '}
        <select
          // A choice saved redraws the page: a new key shows it, where defaultValue would not.
          key={chosen ?? ''}
          name="group"
          defaultValue={chosen ?? ''}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          <option value="">{t('allFriends')}</option>
          {groups.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </form>
  );
}
