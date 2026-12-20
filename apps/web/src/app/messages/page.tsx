import { MESSAGES_PER_PAGE } from '@orkult/contracts/message-rules';
import type { ListMessagesRequest } from '@orkult/contracts/messages';
import { Frame, SmallButtonLink, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LiveRedraw } from '../../live/use-live-redraw.ts';
import { FOLDERS, folderNamed } from '../../messages/folders.ts';
import { messagesLink, writeMessageLink } from '../../messages/links.ts';
import { MessageList } from '../../messages/message-list.tsx';
import { MessagesForm, SelectedButtons, SelectMessages } from '../../messages/selecting.tsx';
import { unreadMessages } from '../../messages/unread.ts';
import { PageLayout } from '../../page/page-layout.tsx';
import { requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { unlessInvalid } from '../../server/connect.ts';
import { messages } from '../../server/messages.ts';
import styles from './messages.module.css';

type MessagesSearch = {
  folder?: string;
  older?: string;
  newer?: string;
  last?: string;
  /** Back from "escrever", with the message on its way. */
  sent?: string;
};
type MessagesPageProps = { searchParams: Promise<MessagesSearch> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Messages');
  return { title: t('title') };
}

/** "mensagens": the inbox, the sent ones and the trash, twenty a page, newest first. */
export default async function MessagesPage({ searchParams }: MessagesPageProps) {
  const { account, profile } = await requirePerson();
  const params = await searchParams;
  const t = await getTranslations('Messages');
  const folder = folderNamed(params.folder);
  const ownerId = account.userId;

  const [list, unread] = await Promise.all([
    // An id that cannot be one, typed into the address: the page does not exist.
    unlessInvalid(
      messages().listMessages({
        ownerId,
        folder: FOLDERS[folder],
        pageSize: MESSAGES_PER_PAGE,
        page: pageOf(params),
      }),
      undefined,
    ),
    unreadMessages(ownerId),
  ]);
  if (!list) notFound();
  const first = list.messages[0]?.id;
  const last = list.messages.at(-1)?.id;
  const link = (to: Record<string, string>) => messagesLink(folder, to);
  const any = list.messages.length > 0;
  const pager = (list.hasNewer || list.hasOlder) && (
    <nav className={styles.pager} aria-label={t('pages')}>
      <Step to={list.hasNewer && link({})}>{t('first')}</Step>
      <Step to={list.hasNewer && first !== undefined && link({ newer: first })}>
        &lt; {t('previous')}
      </Step>
      <Step to={list.hasOlder && last !== undefined && link({ older: last })}>
        {t('next')} &gt;
      </Step>
      <Step to={list.hasOlder && link({ last: '1' })}>{t('last')}</Step>
    </nav>
  );
  const tabs = [
    {
      key: 'inbox',
      label: unread ? t('inboxUnread', { count: unread }) : t('inbox'),
      href: messagesLink(),
    },
    { key: 'sent', label: t('sent'), href: messagesLink('sent') },
    { key: 'trash', label: t('trash'), href: messagesLink('trash') },
  ];

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <LiveRedraw />
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; {t('title')}
          </>
        }
      >
        <div className={styles.top}>
          <Tabs tabs={tabs} current={folder} label={t('folders')} />
          <SmallButtonLink href={writeMessageLink()}>{t('write')}</SmallButtonLink>
        </div>
        {params.sent && folder === 'sent' && (
          <p className={styles.notice} role="status">
            {t('sentNotice')}
          </p>
        )}
        {folder === 'trash' && <p className={styles.note}>{t('trashNote')}</p>}
        <MessagesForm folder={folder} />
        {any && (
          <div className={styles.toolbar}>
            <span className={styles.actions}>
              <SelectedButtons folder={folder} />
              <SelectMessages />
            </span>
            {pager}
          </div>
        )}
        {any ? (
          <MessageList headings={list.messages} folder={folder} />
        ) : (
          <p className={styles.empty}>{t(`empty.${folder}`)}</p>
        )}
        {any && pager && <div className={styles.bottom}>{pager}</div>}
      </Frame>
    </PageLayout>
  );
}

/** Which page of the folder the address asks for; the newest when it asks for none. */
function pageOf({ older, newer, last }: MessagesSearch): ListMessagesRequest['page'] {
  if (older) return { $case: 'olderThan', value: older };
  if (newer) return { $case: 'newerThan', value: newer };
  if (last) return { $case: 'oldest', value: true };
  return { $case: 'newest', value: true };
}

/** A link of the pager, or grey text where there is no page to go to. */
function Step({ to, children }: { to: string | false; children: ReactNode }) {
  return to ? <a href={to}>{children}</a> : <span className={styles.nowhere}>{children}</span>;
}
