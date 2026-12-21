'use client';

import { LinkButton, SmallButton } from '@orkult/ui';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { deleteScraps, reportSpam } from './actions.ts';
import styles from './selecting.module.css';

/**
 * The form that deletes. It holds no fields: the boxes and the "apagar" buttons of the scraps
 * name it, so the answer boxes, which are forms too, can sit among them.
 */
export const DELETE_FORM = 'delete-scraps';

function checkboxes(): HTMLInputElement[] {
  return [
    ...document.querySelectorAll<HTMLInputElement>(`input[form="${DELETE_FORM}"][name="scrap"]`),
  ];
}

/** Deleting is for good, and a report goes to the staff: either is asked first. */
export function DeleteForm({ ownerId }: { ownerId: string }) {
  const t = useTranslations('Scraps');
  const back = `${usePathname()}?${useSearchParams()}`;
  return (
    <form
      id={DELETE_FORM}
      action={deleteScraps}
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const one = submitter?.getAttribute('name') === 'only';
        const count = one ? 1 : checkboxes().filter(({ checked }) => checked).length;
        // React names a button with an action of its own: "denunciar spam" is told by a mark.
        const question = submitter?.hasAttribute('data-spam') ? 'confirmSpam' : 'confirmDelete';
        if (count === 0 || !window.confirm(t(question, { count }))) event.preventDefault();
      }}
    >
      <input type="hidden" name="owner" value={ownerId} />
      <input type="hidden" name="back" value={back} />
    </form>
  );
}

/** "excluir recados selecionados" and, beside it, "denunciar spam" (2008). */
export function DeleteSelected() {
  const t = useTranslations('Scraps');
  return (
    <span className={styles.buttons}>
      <SmallButton form={DELETE_FORM}>{t('deleteSelected')}</SmallButton>
      <SmallButton form={DELETE_FORM} formAction={reportSpam} data-spam>
        {t('reportSpam')}
      </SmallButton>
    </span>
  );
}

/** "Selecionar: Todos, Nenhum". */
export function SelectScraps() {
  const t = useTranslations('Scraps');
  const checkAll = (checked: boolean) => {
    for (const box of checkboxes()) box.checked = checked;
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
