import { MAX_SUBJECT_LENGTH } from '@orkult/contracts/message-rules';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { ComponentProps } from 'react';
import { communityView, messagesMembers } from '../../../communities/community.ts';
import type { Recipient } from '../../../messages/actions.ts';
import { messagesLink } from '../../../messages/links.ts';
import { MessageForm } from '../../../messages/message-form.tsx';
import { PageLayout } from '../../../page/page-layout.tsx';
import { fullName } from '../../../people/names.ts';
import { cardsOf, requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { unlessInvalid } from '../../../server/connect.ts';
import { friends } from '../../../server/friends.ts';
import { messages } from '../../../server/messages.ts';
import { groupChoicesOf } from '../../../updates/groups.ts';

type WriteSearch = { uid?: string; group?: string; cmm?: string; re?: string };
type WritePageProps = { searchParams: Promise<WriteSearch> };
type FormProps = ComponentProps<typeof MessageForm>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Messages');
  return { title: t('writeTitle') };
}

/** "escrever": to a friend or a group chosen here, or to whom the link that opened it names. */
export default async function WriteMessagePage({ searchParams }: WritePageProps) {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Messages');
  const form = await formFor(account.userId, await searchParams);
  if (!form) notFound();

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame
        title={t('writeTitle')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={messagesLink()}>{t('title')}</a> &gt;{' '}
            {t('write')}
          </>
        }
      >
        <MessageForm {...form} />
      </Frame>
    </PageLayout>
  );
}

/** What the box starts with; nothing when the link names someone or something that is not there. */
async function formFor(userId: string, { uid, group, cmm, re }: WriteSearch) {
  const t = await getTranslations('Messages');
  if (uid) {
    const [card] = await unlessInvalid(cardsOf([uid]), []);
    if (!card) return undefined;
    return fixed({ kind: 'person', id: card.userId }, fullName(card));
  }
  if (group) {
    const chosen = (await groupChoicesOf(userId)).find(({ id }) => id === group);
    if (!chosen) return undefined;
    return fixed({ kind: 'group', id: chosen.id }, t('groupLabel', { name: chosen.name }));
  }
  if (cmm) {
    // Only who may write to the members sees the box; Mensagens checks it again when it is sent.
    const view = await communityView(cmm);
    if (!view || !messagesMembers(view)) return undefined;
    const { community } = view;
    return fixed({ kind: 'community', id: community.id }, t('membersOf', { name: community.name }));
  }
  if (re) return replyTo(userId, re);
  return choices(userId);
}

function fixed(recipient: Recipient, label: string, subject?: string): FormProps {
  return { fixed: { recipient, label }, subject };
}

/** "responder": to whoever sent it, about the same, as mail does. */
async function replyTo(userId: string, messageId: string): Promise<FormProps | undefined> {
  const t = await getTranslations('Messages');
  const { message } = await unlessInvalid(
    messages().openMessage({ ownerId: userId, messageId, keepUnread: true }),
    {
      message: undefined,
    },
  );
  const heading = message?.heading;
  if (!heading || heading.senderId === userId) return undefined;
  const [sender] = await cardsOf([heading.senderId]);
  if (!sender) return undefined;
  const subject = /^re:/i.test(heading.subject)
    ? heading.subject
    : t('replySubject', { subject: heading.subject });
  return fixed(
    { kind: 'person', id: sender.userId },
    fullName(sender),
    subject.slice(0, MAX_SUBJECT_LENGTH),
  );
}

/** Every friend, by name, and one's groups, to choose from. */
async function choices(userId: string): Promise<FormProps> {
  const [{ userIds }, groups] = await Promise.all([
    friends().allFriends({ userId }),
    groupChoicesOf(userId),
  ]);
  const cards = await cardsOf(userIds);
  const named = cards
    .map((card) => ({ id: card.userId, name: fullName(card) }))
    .sort((one, other) => one.name.localeCompare(other.name));
  return { friends: named, groups };
}
