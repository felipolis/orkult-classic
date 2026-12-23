'use client';

import { SmallButton } from '@orkult/ui';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { countChecked } from '@/components/select-all.tsx';
import { deleteMessages, markRead, reportSpam } from './actions.ts';
import { deletesForGood, type FolderKey } from './folder-key.ts';

/**
 * The form of a folder. It holds no fields: the boxes and buttons of the lines name it, so they
 * can sit in the table. "apagar" sends it as it is; the other buttons send it elsewhere.
 */
export const MESSAGES_FORM = 'messages';

/** Deleting for good, and a report to the staff, are asked first. */
export function MessagesForm({ folder }: { folder: FolderKey }) {
  const t = useTranslations('Messages');
  const back = `${usePathname()}?${useSearchParams()}`;
  return (
    <form
      id={MESSAGES_FORM}
      action={deleteMessages}
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const count = submitter?.hasAttribute('data-one') ? 1 : countChecked(MESSAGES_FORM);
        const question = submitter?.hasAttribute('data-spam')
          ? 'confirmSpam'
          : deletesForGood(folder) && 'confirmDeleteForGood';
        const sure = !question || window.confirm(t(question, { count }));
        if (count === 0 || !sure) event.preventDefault();
      }}
    >
      <input type="hidden" name="folder" value={folder} />
      <input type="hidden" name="back" value={back} />
    </form>
  );
}

/** "apagar" and, in the inbox, "marcar como lida" and "denunciar spam", for every one checked. */
export function SelectedButtons({ folder }: { folder: FolderKey }) {
  const t = useTranslations('Messages');
  return (
    <>
      <SmallButton form={MESSAGES_FORM}>
        {t(deletesForGood(folder) ? 'deleteForGood' : 'delete')}
      </SmallButton>{' '}
      {folder === 'inbox' && (
        <>
          <SmallButton form={MESSAGES_FORM} formAction={markRead}>
            {t('markRead')}
          </SmallButton>{' '}
          <SmallButton form={MESSAGES_FORM} formAction={reportSpam} data-spam>
            {t('reportSpam')}
          </SmallButton>
        </>
      )}
    </>
  );
}

/**
 * The buttons of one message, opened: "denunciar spam", where it can be, and "apagar". A button
 * with an action of its own sends no value, so the form names the message.
 */
export function OpenedButtons({
  messageId,
  folder,
  maySpam,
}: {
  messageId: string;
  folder: FolderKey;
  maySpam: boolean;
}) {
  const t = useTranslations('Messages');
  return (
    <>
      <input type="hidden" form={MESSAGES_FORM} name="only" value={messageId} />
      {maySpam && (
        <SmallButton form={MESSAGES_FORM} formAction={reportSpam} data-one data-spam>
          {t('reportSpam')}
        </SmallButton>
      )}
      <SmallButton form={MESSAGES_FORM} data-one>
        {t(deletesForGood(folder) ? 'deleteForGood' : 'delete')}
      </SmallButton>
    </>
  );
}
