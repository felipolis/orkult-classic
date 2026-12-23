import { Frame, SmallButtonLink, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { folderNamed } from '@/features/messages/folder-key.ts';
import { type FolderPage, FolderView } from '@/features/messages/folder-view.tsx';
import { messagesLink, writeMessageLink } from '@/features/messages/links.ts';
import { unreadMessages } from '@/features/messages/unread.ts';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { spamLink } from '@/features/spam/links.ts';
import { LiveRedraw } from '@/lib/use-live-redraw.ts';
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
