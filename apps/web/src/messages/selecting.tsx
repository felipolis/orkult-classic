'use client';

import { LinkButton, SmallButton } from '@orkult/ui';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { deleteMessages, markRead } from './actions.ts';
import type { FolderKey } from './folders.ts';

/**
 * The form of a folder. It holds no fields: the boxes and buttons of the lines name it, so they
 * can sit in the table. "apagar" sends it as it is; "marcar como lida" sends it elsewhere.
 */
export const MESSAGES_FORM = 'messages';

function checkboxes(): HTMLInputElement[] {
  return [
    ...document.querySelectorAll<HTMLInputElement>(
      `input[form="${MESSAGES_FORM}"][name="message"]`,
    ),
  ];
}

function chosen(): number {
  return checkboxes().filter(({ checked }) => checked).length;
}

/** From the trash a message goes for good: that is asked first. */
export function MessagesForm({ folder }: { folder: FolderKey }) {
  const t = useTranslations('Messages');
  const back = `${usePathname()}?${useSearchParams()}`;
  return (
    <form
      id={MESSAGES_FORM}
      action={deleteMessages}
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('name');
        const count = submitter === 'only' ? 1 : chosen();
        const sure =
          submitter === 'mark' ||
          folder !== 'trash' ||
          window.confirm(t('confirmDeleteForGood', { count }));
        if (count === 0 || !sure) event.preventDefault();
      }}
    >
      <input type="hidden" name="folder" value={folder} />
      <input type="hidden" name="back" value={back} />
    </form>
  );
}

/** "apagar" and, in the inbox, "marcar como lida", for every message checked. */
export function SelectedButtons({ folder }: { folder: FolderKey }) {
  const t = useTranslations('Messages');
  return (
    <>
      <SmallButton form={MESSAGES_FORM}>
        {t(folder === 'trash' ? 'deleteForGood' : 'delete')}
      </SmallButton>{' '}
      {folder === 'inbox' && (
        <SmallButton form={MESSAGES_FORM} name="mark" formAction={markRead}>
          {t('markRead')}
        </SmallButton>
      )}
    </>
  );
}

/** "Selecionar: Todos, Nenhum". */
export function SelectMessages() {
  const t = useTranslations('Messages');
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
