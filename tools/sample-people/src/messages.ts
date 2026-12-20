import { randomUUID } from 'node:crypto';
import { StarterGroup } from '@orkult/contracts/friends';
import { Folder, type SendMessageRequest } from '@orkult/contracts/messages';
import { friends, messages } from './services.ts';

type SampleMessage = {
  from: string;
  /** A person, or one of the groups the sender's account started with. */
  to: { person: string } | { group: StarterGroup };
  subject: string;
  body: string;
  /** Opened by Alice already, so the inbox shows read and unread ones. */
  read?: boolean;
};

/** Private messages, oldest first: Alice's inbox gets some read, some not, and one to a group. */
const sampleMessages: SampleMessage[] = [
  {
    from: 'grace',
    to: { person: 'alice' },
    subject: 'Book club list',
    body: 'Here is the list for next month:\n1. [b]Persuasion[/b]\n2. The Remains of the Day\nVote on Thursday! [:)]',
    read: true,
  },
  {
    from: 'alice',
    to: { group: StarterGroup.STARTER_GROUP_BEST_FRIENDS },
    subject: 'Saturday picnic',
    body: 'Picnic at the park on Saturday, 2pm. Bring something to eat [;)]',
  },
  {
    from: 'daniel',
    to: { person: 'alice' },
    subject: 'Slides for Monday',
    body: 'Could you look at the slides before Monday? Only the last part changed.',
  },
  {
    from: 'ben',
    to: { person: 'alice' },
    subject: 'Re: Saturday picnic',
    body: 'Count me in! I will bring the [orange]orange juice[/orange] [:D]',
  },
];

/** Sent once: when Alice already has messages, they were all sent before. */
export async function addMessages(id: (key: string) => string): Promise<void> {
  const alice = id('alice');
  const { messages: inbox } = await messages.listMessages({
    ownerId: alice,
    folder: Folder.FOLDER_INBOX,
    pageSize: 1,
    page: { $case: 'newest', value: true },
  });
  if (inbox.length > 0) return;
  for (const { from, to, subject, body, read } of sampleMessages) {
    const { outcome } = await messages.sendMessage({
      senderId: id(from),
      sendKey: randomUUID(),
      to: await addressOf(id(from), to, id),
      subject,
      body,
    });
    if (outcome?.$case !== 'sent') throw new Error(`${from} could not send "${subject}"`);
    if (read) await messages.markRead({ ownerId: alice, messageIds: [outcome.value] });
  }
}

async function addressOf(
  senderId: string,
  to: SampleMessage['to'],
  id: (key: string) => string,
): Promise<SendMessageRequest['to']> {
  if ('person' in to) return { $case: 'personId', value: id(to.person) };
  const { groups } = await friends.listGroups({ ownerId: senderId });
  const group = groups.find(({ starter }) => starter === to.group);
  if (!group) throw new Error(`no starter group ${to.group}`);
  return { $case: 'groupId', value: group.groupId };
}
