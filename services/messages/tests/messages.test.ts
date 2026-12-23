import { randomUUID, randomUUIDv7 } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { MESSAGES_PER_HOUR } from '@orkult/contracts/message-rules';
import {
  Folder,
  type Heading,
  SendDenial,
  type SendMessageRequest,
} from '@orkult/contracts/messages';
import { MessagesEvent } from '@orkult/contracts/messages-events';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { type Mensagens, startMensagens } from './support/mensagens.js';

/** The first event waits for Kafka to hand the topics to the service. */
const READ_WITHIN_MS = 30_000;

let mensagens: Mensagens;

beforeAll(async () => {
  mensagens = await startMensagens();
}, 240_000);

afterAll(async () => {
  await mensagens?.stop();
});

describe('a message to one person', () => {
  test('one copy in their inbox, unread, and one in the sender’s sent ones', async () => {
    const [ana, caio] = people(2);
    mensagens.announced();

    const id = await sent(ana, toPerson(caio), 'trabalho de sexta', 'Você fica com os slides?');

    expect(await inbox(caio)).toEqual([
      expect.objectContaining({ id, senderId: ana, subject: 'trabalho de sexta', read: false }),
    ]);
    expect(await folder(ana, Folder.FOLDER_SENT)).toEqual([
      expect.objectContaining({ id, toIds: [caio], toCount: 1, read: true }),
    ]);
    expect(await inbox(ana)).toEqual([]);
    expect(await unread(caio)).toBe(1);
    await vi.waitFor(() =>
      expect(mensagens.announced()).toEqual([
        expect.objectContaining({
          key: ana,
          id,
          event: expect.objectContaining({ $case: 'sent' }),
        }),
      ]),
    );
    await vi.waitFor(async () => expect(await mensagens.liveNotices(caio)).toBe(1), READ_WITHIN_MS);
  });

  test('opening it shows the text with colors and smileys, never HTML, and reads it', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'oi', '[b]oi[/b] <i>caio</i> [:)]');

    const { message } = await mensagens.openMessage({
      ownerId: caio,
      messageId: id,
      keepUnread: false,
    });
    expect(message?.folder).toBe(Folder.FOLDER_INBOX);
    expect(message?.html).toBe(
      '<b>oi</b> &lt;i&gt;caio&lt;/i&gt; <img class="smiley" src="/img/smileys/smile.png" alt="[:)]" />',
    );
    expect(message?.heading?.read).toBe(true);
    expect(await unread(caio)).toBe(0);
    expect((await inbox(caio))[0]?.read).toBe(true);
  });

  test('the reply form only looks: an unread message stays unread', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'oi', 'tudo bem?');

    const { message } = await mensagens.openMessage({
      ownerId: caio,
      messageId: id,
      keepUnread: true,
    });
    expect(message?.heading?.read).toBe(false);
    expect(await unread(caio)).toBe(1);
  });

  test('the subject is one line, with no marks that turn text around', async () => {
    const [ana, caio] = people(2);
    await sent(ana, toPerson(caio), 'oi\ncaio\u202Etxt.exe\u0007', 'tudo bem?');
    expect((await inbox(caio))[0]?.subject).toBe('oi caio txt.exe');
  });

  test('only its owner opens a copy', async () => {
    const [ana, caio, duda] = people(3);
    const id = await sent(ana, toPerson(caio), 'só nosso', 'segredo');
    expect(
      await mensagens.openMessage({ ownerId: duda, messageId: id, keepUnread: false }),
    ).toEqual({});
    expect(await unread(caio)).toBe(1);
  });

  test('empty, too long, to oneself or to someone without a profile is refused', async () => {
    const [ana, caio] = people(2);
    expect(await denial(ana, toPerson(caio), 'assunto', '   ')).toBe(SendDenial.SEND_DENIAL_EMPTY);
    expect(await denial(ana, toPerson(caio), 'a', 'x'.repeat(1_025))).toBe(
      SendDenial.SEND_DENIAL_TOO_LONG,
    );
    expect(await denial(ana, toPerson(caio), 'x'.repeat(101), 'oi')).toBe(
      SendDenial.SEND_DENIAL_TOO_LONG,
    );
    expect(await denial(ana, toPerson(ana), 'eu', 'oi')).toBe(SendDenial.SEND_DENIAL_NOBODY);
    expect(await denial(ana, toPerson('999999'), 'quem?', 'oi')).toBe(
      SendDenial.SEND_DENIAL_NO_PROFILE,
    );
    expect(await inbox(caio)).toEqual([]);
    expect(await folder(ana, Folder.FOLDER_SENT)).toEqual([]);
  });

  test('a line break typed on Windows counts as one character', async () => {
    const [ana, caio] = people(2);
    const body = `${'a'.repeat(511)}\r\n${'b'.repeat(512)}`;
    expect(await sent(ana, toPerson(caio), 'longa', body)).toBeTruthy();
  });
});

describe('one message per send', () => {
  test('ten tries with the same key, at once, make one message, counted once', async () => {
    const [ana, caio] = people(2);
    const sendKey = randomUUID();
    const answers = await Promise.all(
      Array.from({ length: 10 }, () =>
        mensagens.sendMessage({
          senderId: ana,
          sendKey,
          to: toPerson(caio),
          subject: 'a',
          body: 'b',
        }),
      ),
    );
    const ids = new Set(answers.map(({ outcome }) => outcome?.$case === 'sent' && outcome.value));
    expect(ids.size).toBe(1);
    expect(await inbox(caio)).toHaveLength(1);
    expect(await folder(ana, Folder.FOLDER_SENT)).toHaveLength(1);
    expect(await unread(caio)).toBe(1);
  });

  test('a key is for one message: used for someone else or another text, it is refused', async () => {
    const [ana, caio, duda] = people(3);
    const sendKey = randomUUID();
    await mensagens.sendMessage({
      senderId: ana,
      sendKey,
      to: toPerson(caio),
      subject: 'a',
      body: 'b',
    });
    await expect(
      mensagens.sendMessage({
        senderId: ana,
        sendKey,
        to: toPerson(duda),
        subject: 'a',
        body: 'b',
      }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
    await expect(
      mensagens.sendMessage({
        senderId: ana,
        sendKey,
        to: toPerson(caio),
        subject: 'a',
        body: 'c',
      }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
    expect(await inbox(duda)).toEqual([]);
  });

  test('while Kafka does not answer, nothing is written; the same key later makes one message', async () => {
    const [ana, caio] = people(2);
    const request = message(ana, toPerson(caio), 'enviando…', 'oi');
    mensagens.kafka.pause();
    try {
      await expect(mensagens.sendMessage(request)).rejects.toMatchObject({
        code: status.UNAVAILABLE,
      });
      expect(await folder(ana, Folder.FOLDER_SENT)).toEqual([]);
    } finally {
      mensagens.kafka.resume();
    }

    await vi.waitFor(
      async () => {
        const { outcome } = await mensagens.sendMessage(request);
        expect(outcome?.$case).toBe('sent');
      },
      { timeout: READ_WITHIN_MS, interval: 1_000 },
    );
    // The first try may still reach Kafka late: it is the same message.
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    expect(await inbox(caio)).toHaveLength(1);
    expect(await unread(caio)).toBe(1);
  });

  test('a message whose writing fell after Kafka is finished from the topic', async () => {
    const [ana, caio] = people(2);
    const messageId = '0193c41d-0b7a-7e19-8c3f-2a5d9e6b1c84';
    await mensagens.kafka.send('messages', sentEvent(messageId, ana, [caio]), messageId);

    await vi.waitFor(
      async () => expect((await inbox(caio)).map(({ id }) => id)).toEqual([messageId]),
      READ_WITHIN_MS,
    );
    expect((await folder(ana, Folder.FOLDER_SENT)).map(({ id }) => id)).toEqual([messageId]);
    expect(await unread(caio)).toBe(1);
  });

  test('a late copy of the event does not bring back a copy deleted for good', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'vai sumir', 'tchau');
    await mensagens.deleteMessages({
      ownerId: caio,
      folder: Folder.FOLDER_INBOX,
      messageIds: [id],
    });
    await mensagens.deleteMessages({
      ownerId: caio,
      folder: Folder.FOLDER_TRASH,
      messageIds: [id],
    });

    await mensagens.kafka.send('messages', sentEvent(id, ana, [caio]), id);
    const marker = await sent(ana, toPerson(caio), 'depois', 'oi');

    await vi.waitFor(async () => expect((await inbox(caio)).map(({ id }) => id)).toEqual([marker]));
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    expect((await inbox(caio)).map(({ id }) => id)).toEqual([marker]);
    expect(await folder(caio, Folder.FOLDER_TRASH)).toEqual([]);
    expect(await unread(caio)).toBe(1);
  });
});

describe('ignoring', () => {
  test('whoever ignores the sender gets nothing, and the sender sees it sent all the same', async () => {
    const [ana, caio] = people(2);
    mensagens.ignore(caio, ana);

    const { outcome } = await mensagens.sendMessage(
      message(ana, toPerson(caio), 'oi', 'tudo bem?'),
    );
    const id = outcome?.$case === 'sent' ? outcome.value : undefined;

    expect(await folder(ana, Folder.FOLDER_SENT)).toEqual([
      expect.objectContaining({ id, toIds: [caio], toCount: 1 }),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    expect(await inbox(caio)).toEqual([]);
    expect(await unread(caio)).toBe(0);
    expect(await mensagens.liveNotices(caio)).toBe(0);
  });
});

describe('to a group of friends', () => {
  test('each friend in the group gets a copy of their own; the sent one names them', async () => {
    const [ana, ...friends] = people(13);
    const group = mensagens.newGroup(ana, friends);

    const id = await sent(ana, { $case: 'groupId', value: group }, 'festa', 'Sábado lá em casa!');

    for (const friend of friends) {
      await vi.waitFor(
        async () => expect((await inbox(friend)).map(({ id }) => id)).toEqual([id]),
        READ_WITHIN_MS,
      );
      expect(await unread(friend)).toBe(1);
    }
    const [sentCopy] = await folder(ana, Folder.FOLDER_SENT);
    expect(sentCopy?.toCount).toBe(12);
    expect(sentCopy?.toIds).toHaveLength(10);
  });

  test('deleting one copy leaves the others', async () => {
    const [ana, bia, caio] = people(3);
    const group = mensagens.newGroup(ana, [bia, caio]);
    const id = await sent(ana, { $case: 'groupId', value: group }, 'oi', 'oi');
    await vi.waitFor(async () => expect(await inbox(caio)).toHaveLength(1), READ_WITHIN_MS);
    await vi.waitFor(async () => expect(await inbox(bia)).toHaveLength(1), READ_WITHIN_MS);

    await mensagens.deleteMessages({ ownerId: bia, folder: Folder.FOLDER_INBOX, messageIds: [id] });

    expect(await inbox(bia)).toEqual([]);
    expect(await inbox(caio)).toHaveLength(1);
    expect(await folder(ana, Folder.FOLDER_SENT)).toHaveLength(1);
  });

  test('a group of someone else’s, or an empty one, reaches nobody', async () => {
    const [ana, bia, caio] = people(3);
    const hers = mensagens.newGroup(bia, [caio]);
    const empty = mensagens.newGroup(ana, []);
    expect(await denial(ana, { $case: 'groupId', value: hers }, 'a', 'b')).toBe(
      SendDenial.SEND_DENIAL_NOBODY,
    );
    expect(await denial(ana, { $case: 'groupId', value: empty }, 'a', 'b')).toBe(
      SendDenial.SEND_DENIAL_NOBODY,
    );
  });
});

describe('to the members of a community', () => {
  test('every member but the sender gets it, with the community on it', async () => {
    const [owner, ...members] = people(4);
    const community = mensagens.newCommunity([owner], members);

    const id = await sent(owner, { $case: 'communityId', value: community }, 'regras', 'Leiam!');

    for (const member of members) {
      await vi.waitFor(async () => expect(await inbox(member)).toHaveLength(1), READ_WITHIN_MS);
      expect((await inbox(member))[0]).toMatchObject({ id, communityId: community });
    }
    expect(await inbox(owner)).toEqual([]);
  });

  test('whatever Comunidades refuses is refused', async () => {
    const [owner, member] = people(2);
    const community = mensagens.newCommunity([owner], [member]);
    expect(await denial(member, { $case: 'communityId', value: community }, 'a', 'b')).toBe(
      SendDenial.SEND_DENIAL_COMMUNITY,
    );
    expect(await denial(owner, { $case: 'communityId', value: '777777' }, 'a', 'b')).toBe(
      SendDenial.SEND_DENIAL_COMMUNITY,
    );
  });
});

describe('the folders', () => {
  test('twenty at a time, newest first, and the pages around', async () => {
    const [ana, caio] = people(2);
    const ids: string[] = [];
    for (let each = 1; each <= 25; each++)
      ids.push(await sent(ana, toPerson(caio), `${each}`, 'oi'));
    const newestFirst = [...ids].reverse();

    const first = await page(caio, { $case: 'newest', value: true });
    expect(first.messages.map(({ id }) => id)).toEqual(newestFirst.slice(0, 20));
    expect(first).toMatchObject({ hasNewer: false, hasOlder: true });

    const second = await page(caio, { $case: 'olderThan', value: newestFirst[19] as string });
    expect(second.messages.map(({ id }) => id)).toEqual(newestFirst.slice(20));
    expect(second).toMatchObject({ hasNewer: true, hasOlder: false });

    const back = await page(caio, { $case: 'newerThan', value: newestFirst[20] as string });
    expect(back.messages.map(({ id }) => id)).toEqual(newestFirst.slice(0, 20));
    expect(back).toMatchObject({ hasNewer: false, hasOlder: true });

    const last = await page(caio, { $case: 'oldest', value: true });
    expect(last.messages.map(({ id }) => id)).toEqual(newestFirst.slice(5));
    expect(last).toMatchObject({ hasNewer: true, hasOlder: false });
  });

  test('marcar como lida', async () => {
    const [ana, caio] = people(2);
    const one = await sent(ana, toPerson(caio), 'um', 'oi');
    const two = await sent(ana, toPerson(caio), 'dois', 'oi');
    // Each message that arrived told Caio's open pages.
    await vi.waitFor(async () => expect(await mensagens.liveNotices(caio)).toBe(2), READ_WITHIN_MS);

    await mensagens.markRead({ ownerId: caio, messageIds: [one] });
    expect(await unread(caio)).toBe(1);
    expect((await inbox(caio)).map(({ id, read }) => [id, read])).toEqual([
      [two, false],
      [one, true],
    ]);
    // His other pages are told; marking it again changes nothing, and tells nobody.
    expect(await mensagens.liveNotices(caio)).toBe(3);
    await mensagens.markRead({ ownerId: caio, messageIds: [one] });
    expect(await mensagens.liveNotices(caio)).toBe(3);

    await mensagens.deleteMessages({
      ownerId: caio,
      folder: Folder.FOLDER_INBOX,
      messageIds: [two],
    });
    expect(await mensagens.liveNotices(caio)).toBe(4);
    await mensagens.deleteMessages({
      ownerId: caio,
      folder: Folder.FOLDER_INBOX,
      messageIds: [two],
    });
    expect(await mensagens.liveNotices(caio)).toBe(4);
  });

  test('apagar: to the trash, unread no more; from the trash, for good', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'lixo', 'oi');

    expect(
      await mensagens.deleteMessages({
        ownerId: caio,
        folder: Folder.FOLDER_INBOX,
        messageIds: [id],
      }),
    ).toEqual({
      deleted: 1,
    });
    expect(await inbox(caio)).toEqual([]);
    expect(await folder(caio, Folder.FOLDER_TRASH)).toEqual([
      expect.objectContaining({ id, read: true }),
    ]);
    expect(await unread(caio)).toBe(0);
    expect(
      (await mensagens.openMessage({ ownerId: caio, messageId: id, keepUnread: false })).message
        ?.folder,
    ).toBe(Folder.FOLDER_TRASH);

    await mensagens.deleteMessages({
      ownerId: caio,
      folder: Folder.FOLDER_TRASH,
      messageIds: [id],
    });
    expect(await folder(caio, Folder.FOLDER_TRASH)).toEqual([]);
    expect(
      await mensagens.openMessage({ ownerId: caio, messageId: id, keepUnread: false }),
    ).toEqual({});
    // The sender's copy is the sender's.
    expect(await folder(ana, Folder.FOLDER_SENT)).toHaveLength(1);
  });

  test('the sender deletes their sent copy, and the other copy stays', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'enviada', 'oi');
    await mensagens.deleteMessages({ ownerId: ana, folder: Folder.FOLDER_SENT, messageIds: [id] });
    expect(await folder(ana, Folder.FOLDER_SENT)).toEqual([]);
    expect(await folder(ana, Folder.FOLDER_TRASH)).toHaveLength(1);
    expect(await inbox(caio)).toHaveLength(1);
  });

  test('the same copy deleted many times at once goes to the trash once', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'duplo', 'oi');
    const answers = await Promise.all(
      Array.from({ length: 6 }, () =>
        mensagens.deleteMessages({ ownerId: caio, folder: Folder.FOLDER_INBOX, messageIds: [id] }),
      ),
    );
    // One of them moved it; the others found it gone from the inbox, and left the trash alone.
    expect(answers.reduce((sum, { deleted }) => sum + deleted, 0)).toBe(1);
    expect(await folder(caio, Folder.FOLDER_TRASH)).toHaveLength(1);
    expect(await unread(caio)).toBe(0);
  });

  test('opened and deleted at once, the copy ends in the trash and is not counted', async () => {
    const [ana, caio] = people(2);
    const ids = await Promise.all(
      Array.from({ length: 5 }, (_, each) => sent(ana, toPerson(caio), `${each}`, 'oi')),
    );
    await Promise.all(
      ids.flatMap((id) => [
        mensagens.openMessage({ ownerId: caio, messageId: id, keepUnread: false }),
        mensagens.deleteMessages({ ownerId: caio, folder: Folder.FOLDER_INBOX, messageIds: [id] }),
        mensagens.markRead({ ownerId: caio, messageIds: [id] }),
      ]),
    );
    expect(await inbox(caio)).toEqual([]);
    expect(await folder(caio, Folder.FOLDER_TRASH)).toHaveLength(5);
    expect(await unread(caio)).toBe(0);
  });

  test('more than a page at once is refused', async () => {
    const [caio] = people(1);
    const ids = Array.from({ length: 21 }, () => '0193c41d-0b7a-7e19-8c3f-2a5d9e6b1c84');
    await expect(
      mensagens.deleteMessages({ ownerId: caio, folder: Folder.FOLDER_INBOX, messageIds: ids }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});

describe('denunciar spam', () => {
  test('the message goes from the inbox to the "spam" folder, and to the staff with its text', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'promoção', 'Compre já!');
    mensagens.reports();
    const report = () => mensagens.reportSpam({ ownerId: caio, messageIds: [id] });

    const answers = await Promise.all([report(), report(), report()]);

    expect(answers.reduce((sum, { reported }) => sum + reported, 0)).toBe(1);
    expect(await inbox(caio)).toEqual([]);
    expect(await unread(caio)).toBe(0);
    expect(await folder(caio, Folder.FOLDER_SPAM)).toMatchObject([
      { id, senderId: ana, subject: 'promoção', read: true },
    ]);
    // Nothing tells the sender.
    expect(await folder(ana, Folder.FOLDER_SENT)).toHaveLength(1);
    const kind = ContentKind.CONTENT_KIND_MESSAGE;
    await vi.waitFor(() => {
      const reports = mensagens.reports();
      // Several at once may send several: the same id, so the staff count it once.
      expect(new Set(reports.map(({ id }) => id)).size).toBe(1);
      expect(reports[0]).toMatchObject({
        key: `${kind}:${id}`,
        report: {
          content: { kind, id, authorId: ana },
          reporterId: caio,
          reason: Reason.REASON_SPAM,
          evidence: { title: 'promoção', text: 'Compre já!' },
        },
      });
    });
  });

  test('never a notice of Orkult, one’s own message, nor one that is not in the inbox', async () => {
    const [ana, caio, duda] = people(3);
    const id = await sent(ana, toPerson(caio), 'oi', 'oi');
    const noticeId = randomUUIDv7();
    await mensagens.notice({
      messageId: noticeId,
      senderId: ana,
      recipientId: caio,
      kind: 'fan',
      detail: '',
      target: '',
    });
    await vi.waitFor(async () => expect(await inbox(caio)).toHaveLength(2), READ_WITHIN_MS);

    for (const [ownerId, messageId] of [
      [caio, noticeId],
      [ana, id],
      [duda, id],
    ] as const) {
      expect(await mensagens.reportSpam({ ownerId, messageIds: [messageId] })).toEqual({
        reported: 0,
      });
    }
    expect(await inbox(caio)).toHaveLength(2);
  });

  test('while Kafka does not answer, nothing moves', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'promoção', 'oi');
    mensagens.kafka.pause();
    try {
      await expect(mensagens.reportSpam({ ownerId: caio, messageIds: [id] })).rejects.toThrow();
    } finally {
      mensagens.kafka.resume();
    }
    expect(await inbox(caio)).toHaveLength(1);
    expect(await folder(caio, Folder.FOLDER_SPAM)).toEqual([]);
  });

  test('deleting from the folder is for good; the staff removing it takes every copy', async () => {
    const [ana, bia, caio] = people(3);
    const first = await sent(ana, toPerson(caio), 'um', 'oi');
    const group = mensagens.newGroup(ana, [bia, caio]);
    const second = await sent(ana, { $case: 'groupId', value: group }, 'dois', 'oi');
    await vi.waitFor(async () => expect(await inbox(caio)).toHaveLength(2), READ_WITHIN_MS);
    await vi.waitFor(async () => expect(await inbox(bia)).toHaveLength(1), READ_WITHIN_MS);
    await mensagens.reportSpam({ ownerId: caio, messageIds: [first, second] });

    await mensagens.deleteMessages({
      ownerId: caio,
      folder: Folder.FOLDER_SPAM,
      messageIds: [first],
    });
    expect((await folder(caio, Folder.FOLDER_SPAM)).map(({ id }) => id)).toEqual([second]);
    expect(await folder(caio, Folder.FOLDER_TRASH)).toEqual([]);

    await mensagens.removedByStaff({
      kind: ContentKind.CONTENT_KIND_MESSAGE,
      id: second,
      authorId: ana,
      placeId: '',
    });
    await vi.waitFor(async () => {
      expect(await folder(caio, Folder.FOLDER_SPAM)).toEqual([]);
      expect(await inbox(bia)).toEqual([]);
      expect((await folder(ana, Folder.FOLDER_SENT)).map(({ id }) => id)).toEqual([first]);
    }, READ_WITHIN_MS);
  });
});

describe('what a fall leaves halfway is put right', () => {
  test('an unread id left behind is not counted, and goes', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'oi', 'oi');
    await mensagens.markRead({ ownerId: caio, messageIds: [id] });
    await mensagens.cql('INSERT INTO unread (owner_id, message_id) VALUES (?, ?)', [
      mensagens.long(caio),
      mensagens.uuid(id),
    ]);
    expect(await unread(caio)).toBe(0);
  });

  test('an unread id whose copy is still being written is neither counted nor taken away', async () => {
    const [caio] = people(1);
    const writing = '0193c41d-0b7a-7e19-8c3f-2a5d9e6b1c84';
    await mensagens.cql('INSERT INTO unread (owner_id, message_id) VALUES (?, ?)', [
      mensagens.long(caio),
      mensagens.uuid(writing),
    ]);
    expect(await unread(caio)).toBe(0);
    const { rowLength } = await mensagens.cql('SELECT message_id FROM unread WHERE owner_id = ?', [
      mensagens.long(caio),
    ]);
    expect(rowLength).toBe(1);
  });

  test('a move to the trash that stopped after its decision shows in the trash only', async () => {
    const [ana, caio] = people(2);
    const id = await sent(ana, toPerson(caio), 'meio', 'oi');
    await mensagens.cql(
      "UPDATE copies SET folder = 'trash', read = true WHERE owner_id = ? AND message_id = ?",
      [mensagens.long(caio), mensagens.uuid(id)],
    );

    expect(await inbox(caio)).toEqual([]);
    expect((await folder(caio, Folder.FOLDER_TRASH)).map(({ id }) => id)).toEqual([id]);
    expect(await unread(caio)).toBe(0);
  });
});

describe('too many in an hour', () => {
  test(`the ${MESSAGES_PER_HOUR + 1}th waits, and a double click does not slip through`, async () => {
    const [ana, caio] = people(2);
    for (let each = 0; each < MESSAGES_PER_HOUR; each++) {
      await sent(ana, toPerson(caio), `${each}`, 'oi');
    }
    const request = message(ana, toPerson(caio), 'mais um', 'oi');
    const answers = await Promise.all([
      mensagens.sendMessage(request),
      mensagens.sendMessage(request),
    ]);
    for (const { outcome } of answers) expect(outcome?.$case).toBe('waitSeconds');
    expect(await inbox(caio)).toHaveLength(20);
  });

  test('all at once, no more than the limit go', async () => {
    const [ana, caio] = people(2);
    const answers = await Promise.all(
      Array.from({ length: MESSAGES_PER_HOUR + 10 }, (_, each) =>
        mensagens.sendMessage(message(ana, toPerson(caio), `${each}`, 'oi')),
      ),
    );
    expect(answers.filter(({ outcome }) => outcome?.$case === 'sent')).toHaveLength(
      MESSAGES_PER_HOUR,
    );
  });
});

describe('leaving Orkult', () => {
  test('the box goes, and so does every copy of what the person sent', async () => {
    const [ana, bia, caio] = people(3);
    const group = mensagens.newGroup(ana, [bia, caio]);
    await sent(ana, { $case: 'groupId', value: group }, 'de ana', 'oi');
    const toAna = await sent(caio, toPerson(ana), 'para ana', 'oi');
    const fromBia = await sent(bia, toPerson(caio), 'de bia', 'oi');
    await vi.waitFor(async () => expect(await inbox(caio)).toHaveLength(2), READ_WITHIN_MS);

    await mensagens.deleteAccount(ana);

    await vi.waitFor(
      async () => expect((await inbox(caio)).map(({ id }) => id)).toEqual([fromBia]),
      READ_WITHIN_MS,
    );
    expect(await inbox(bia)).toEqual([]);
    expect(await inbox(ana)).toEqual([]);
    expect(await folder(ana, Folder.FOLDER_SENT)).toEqual([]);
    // What others sent to the one who left stays in their own sent ones.
    expect((await folder(caio, Folder.FOLDER_SENT)).map(({ id }) => id)).toEqual([toAna]);
  });

  test('nothing is written for someone who left, not even by a late event', async () => {
    const [ana, caio, duda] = people(3);
    await sent(ana, toPerson(caio), 'antes', 'oi');
    await mensagens.deleteAccount(caio);
    await vi.waitFor(async () => expect(await inbox(caio)).toEqual([]), READ_WITHIN_MS);

    const late = '0193c41d-0b7a-7e19-8c3f-2a5d9e6b1c99';
    await mensagens.kafka.send('messages', sentEvent(late, ana, [caio]), late);
    // Same key, so read after the late one.
    const marker = await sent(ana, toPerson(duda), 'marca', 'oi');
    await vi.waitFor(async () => expect(await mensagens.liveNotices(duda)).toBe(1), READ_WITHIN_MS);
    expect(marker).toBeTruthy();
    expect(await inbox(caio)).toEqual([]);
  });
});

/** As many people as asked for, each a string: a tuple, so each one taken out is one. */
type People<Count extends number, Taken extends string[] = []> = Taken['length'] extends Count
  ? Taken
  : People<Count, [...Taken, string]>;

function people<Count extends number>(count: Count): People<Count> {
  return Array.from({ length: count }, () => mensagens.newPerson()) as People<Count>;
}

function toPerson(id: string): NonNullable<SendMessageRequest['to']> {
  return { $case: 'personId', value: id };
}

function message(
  senderId: string,
  to: NonNullable<SendMessageRequest['to']>,
  subject: string,
  body: string,
): SendMessageRequest {
  return { senderId, sendKey: randomUUID(), to, subject, body };
}

async function sent(
  senderId: string,
  to: NonNullable<SendMessageRequest['to']>,
  subject: string,
  body: string,
): Promise<string> {
  const { outcome } = await mensagens.sendMessage(message(senderId, to, subject, body));
  if (outcome?.$case !== 'sent') throw new Error(`Not sent: ${JSON.stringify(outcome)}`);
  const id = outcome.value;
  // The copy of one person written to comes from the event, a moment after the answer.
  if (to.$case === 'personId') {
    await vi.waitFor(async () => {
      const { rowLength } = await mensagens.cql(
        'SELECT folder FROM copies WHERE owner_id = ? AND message_id = ?',
        [mensagens.long(to.value), mensagens.uuid(id)],
      );
      expect(rowLength).toBe(1);
    }, READ_WITHIN_MS);
  }
  return id;
}

test('a notice comes to the inbox once, keeps what it is about in the trash, and leaves with its sender', async () => {
  const ana = mensagens.newPerson();
  const bia = mensagens.newPerson();
  const messageId = randomUUIDv7();
  const about = { kind: 'photoTag', detail: '', target: 'a-photo' };
  const notice = { messageId, senderId: bia, recipientId: ana, ...about };
  await mensagens.notice(notice);
  await mensagens.notice(notice);
  await vi.waitFor(async () => expect(await inbox(ana)).toHaveLength(1), 20_000);
  expect((await inbox(ana))[0]).toMatchObject({ senderId: bia, read: false, notice: about });
  expect(await folder(bia, Folder.FOLDER_SENT)).toEqual([]);
  expect(await unread(ana)).toBe(1);

  await mensagens.deleteMessages({
    ownerId: ana,
    folder: Folder.FOLDER_INBOX,
    messageIds: [messageId],
  });
  expect((await folder(ana, Folder.FOLDER_TRASH))[0]?.notice).toEqual(about);
  await mensagens.deleteAccount(bia);
  await vi.waitFor(async () => expect(await folder(ana, Folder.FOLDER_TRASH)).toEqual([]), 20_000);
});

async function denial(
  senderId: string,
  to: NonNullable<SendMessageRequest['to']>,
  subject: string,
  body: string,
): Promise<SendDenial | undefined> {
  const { outcome } = await mensagens.sendMessage(message(senderId, to, subject, body));
  return outcome?.$case === 'denial' ? outcome.value : undefined;
}

function page(
  ownerId: string,
  which: NonNullable<Parameters<Mensagens['listMessages']>[0]['page']>,
) {
  return mensagens.listMessages({
    ownerId,
    folder: Folder.FOLDER_INBOX,
    pageSize: 20,
    page: which,
  });
}

async function folder(ownerId: string, which: Folder): Promise<Heading[]> {
  const { messages } = await mensagens.listMessages({
    ownerId,
    folder: which,
    pageSize: 20,
    page: { $case: 'newest', value: true },
  });
  return messages;
}

function inbox(ownerId: string): Promise<Heading[]> {
  return folder(ownerId, Folder.FOLDER_INBOX);
}

async function unread(ownerId: string): Promise<number> {
  return (await mensagens.countUnread({ ownerId })).unread;
}

function sentEvent(messageId: string, senderId: string, recipientIds: string[]): Uint8Array {
  return MessagesEvent.encode({
    event: {
      $case: 'sent',
      value: {
        messageId,
        senderId,
        addressedIds: recipientIds,
        recipientIds,
        subject: 'oi',
        body: 'oi',
        sentAt: 0,
      },
    },
  }).finish();
}
