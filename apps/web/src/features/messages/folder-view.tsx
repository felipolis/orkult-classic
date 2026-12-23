import { MESSAGES_PER_PAGE } from '@orkult/contracts/message-rules';
import type { ListMessagesRequest } from '@orkult/contracts/messages';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { SelectAll } from '@/components/select-all.tsx';
import { StepNav } from '@/components/step-nav.tsx';
import { unlessInvalid } from '@/server/connect.ts';
import { messages } from '@/server/messages.ts';
import type { FolderKey } from './folder-key.ts';
import styles from './folder-view.module.css';
import { FOLDERS } from './folders.ts';
import { messagesLink } from './links.ts';
import { MessageList } from './message-list.tsx';
import { MESSAGES_FORM, MessagesForm, SelectedButtons } from './selecting.tsx';

/** Which page of a folder the address asks for. */
export type FolderPage = { older?: string; newer?: string; last?: string };

type FolderViewProps = { ownerId: string; folder: FolderKey; page: FolderPage };

/** The messages of a folder, twenty a page, newest first, and what can be done with them. */
export async function FolderView({ ownerId, folder, page }: FolderViewProps) {
  const t = await getTranslations('Messages');
  const list = await unlessInvalid(
    messages().listMessages({
      ownerId,
      folder: FOLDERS[folder],
      pageSize: MESSAGES_PER_PAGE,
      page: pageOf(page),
    }),
    undefined,
  );
  // An id that cannot be one, typed into the address: the page does not exist.
  if (!list) notFound();
  if (list.messages.length === 0) return <p className={styles.empty}>{t(`empty.${folder}`)}</p>;

  const first = list.messages[0]?.id ?? '';
  const last = list.messages.at(-1)?.id ?? '';
  const link = (to: Record<string, string>) => messagesLink(folder, to);
  const pager = (list.hasNewer || list.hasOlder) && (
    <StepNav
      label={t('pages')}
      steps={[
        { text: t('first'), to: list.hasNewer && link({}) },
        { text: `< ${t('previous')}`, to: list.hasNewer && link({ newer: first }) },
        { text: `${t('next')} >`, to: list.hasOlder && link({ older: last }) },
        { text: t('last'), to: list.hasOlder && link({ last: '1' }) },
      ]}
    />
  );
  return (
    <>
      <MessagesForm folder={folder} />
      <div className={styles.toolbar}>
        <span className={styles.actions}>
          <SelectedButtons folder={folder} />
          <SelectAll form={MESSAGES_FORM} />
        </span>
        {pager}
      </div>
      <MessageList headings={list.messages} folder={folder} />
      {pager && <div className={styles.bottom}>{pager}</div>}
    </>
  );
}

/** The newest page when the address asks for none. */
function pageOf({ older, newer, last }: FolderPage): ListMessagesRequest['page'] {
  if (older) return { $case: 'olderThan', value: older };
  if (newer) return { $case: 'newerThan', value: newer };
  if (last) return { $case: 'oldest', value: true };
  return { $case: 'newest', value: true };
}
