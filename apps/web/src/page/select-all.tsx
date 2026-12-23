'use client';

import { LinkButton } from '@orkult/ui';
import { useTranslations } from 'next-intl';

/** The boxes that name this form: they sit beside the items of a list, outside of it. */
export function checkboxesOf(form: string): HTMLInputElement[] {
  return [...document.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][form="${form}"]`)];
}

export function countChecked(form: string): number {
  return checkboxesOf(form).filter(({ checked }) => checked).length;
}

/** "Selecionar: Todos, Nenhum", for the boxes of a form. */
export function SelectAll({ form }: { form: string }) {
  const t = useTranslations('SelectAll');
  const checkAll = (checked: boolean) => {
    for (const box of checkboxesOf(form)) box.checked = checked;
  };
  return (
    <span>
      {t('select')}{' '}
      <LinkButton type="button" onClick={() => checkAll(true)}>
        {t('all')}
      </LinkButton>
      ,{' '}
      <LinkButton type="button" onClick={() => checkAll(false)}>
        {t('none')}
      </LinkButton>
    </span>
  );
}
