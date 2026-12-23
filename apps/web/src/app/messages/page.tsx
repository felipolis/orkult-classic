import { Frame, SmallButtonLink, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LiveRedraw } from '../../live/use-live-redraw.ts';
import { folderNamed } from '../../messages/folder-key.ts';
import { type FolderPage, FolderView } from '../../messages/folder-view.tsx';
import { messagesLink, writeMessageLink } from '../../messages/links.ts';
import { unreadMessages } from '../../messages/unread.ts';
import { PageLayout } from '../../page/page-layout.tsx';
import { requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { spamLink } from '../../spam/links.ts';
import styles from './messages.module.css';

type MessagesSearch = {
  folder?: string;
  /** Back from "escrever", with the message on its way. */
  sent?: string;
  /** Back from "denunciar spam": how many went. */
  spam?: string;
} & FolderPage;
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
  const unread = await unreadMessages(account.userId);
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
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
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
        {params.spam !== undefined && folder === 'inbox' && (
          <p className={styles.notice} role="status">
            {t('spamReported', { count: Number(params.spam) || 0 })}{' '}
            <a href={spamLink('messages')}>{t('spamFolder')}</a>
          </p>
        )}
        <FolderView ownerId={account.userId} folder={folder} page={params} />
      </Frame>
    </PageLayout>
  );
}
