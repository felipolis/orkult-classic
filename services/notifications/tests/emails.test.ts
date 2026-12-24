import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { languages } from '@orkult/contracts/account-rules';
import { AccountEmailRequested, AccountEvent } from '@orkult/contracts/accounts-events';
import { CommunityInvitation, ValidationAsked } from '@orkult/contracts/communities-events';
import { Privacy } from '@orkult/contracts/events';
import { EventsAnnouncement } from '@orkult/contracts/events-announcements';
import { FriendsEvent } from '@orkult/contracts/friends-events';
import { AlbumShared, MediaEvent } from '@orkult/contracts/media-events';
import { NoticeSent } from '@orkult/contracts/messages-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { EmailKind } from '@orkult/contracts/notifications';
import { CrushEvent, ProfileEvent } from '@orkult/contracts/profiles-events';
import { ContentKind } from '@orkult/contracts/reports';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { StaffEmailRequested } from '@orkult/contracts/staff-events';
import { TestimonialsEvent } from '@orkult/contracts/testimonials-events';
import { freePort, type startKafka, type startPostgres } from '@orkult/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { texts } from '../src/emails/texts.js';
import { writeEmail } from '../src/emails/write-email.js';
import type { startMailServer } from './support/mail-server.js';
import { type Person, startNotifications } from './support/notifications.js';

let testNotifications: Awaited<ReturnType<typeof startNotifications>>;
let postgres: Awaited<ReturnType<typeof startPostgres>>;
let kafka: Awaited<ReturnType<typeof startKafka>>;
let mail: Awaited<ReturnType<typeof startMailServer>>;

/**
 * Who exists, as Contas and Perfil would say: Bia, Edu and Gus speak English, Caio has no profile.
 * Dani and Gus are for paqueras and teasers only.
 */
const people: Record<string, Person> = {
  '501': { email: 'ana@example.com', language: 'pt-BR', name: ['Ana', 'Souza <b>'] },
  '502': { email: 'bia@example.com', language: 'en', name: ['Bia', 'Lima'] },
  '503': { email: 'caio@example.com', language: 'pt-BR' },
  '504': { email: 'edu@example.com', language: 'en', name: ['Edu', 'Reis'] },
  '505': { email: 'dani@example.com', language: 'pt-BR', name: ['Dani', 'Moura'] },
  '506': { email: 'gus@example.com', language: 'en', name: ['Gus', 'Hart'] },
  '507': { email: 'hal@example.com', language: 'en', name: ['Hal', 'Diaz'] },
  '508': { email: 'ivy@example.com', language: 'en', name: ['Ivy', 'Cole'] },
  '509': { email: 'joao@example.com', language: 'pt-BR', name: ['João', 'Prado'] },
};

beforeAll(async () => {
  testNotifications = await startNotifications(people);
  ({ postgres, kafka, mail } = testNotifications);
}, 180_000);

afterAll(async () => {
  await testNotifications.stop();
});

test('an event becomes an e-mail with its link, and the secret is erased after it goes', async () => {
  const id = randomUUID();
  const to = await ask({ email: { $case: 'resetPassword', value: { token: 'a-secret' } } }, id);

  const [email] = await received(to, 1);
  expect(email).toMatchObject({
    From: { Address: 'noreply@orkult.local' },
    Subject: 'orkult - escolha uma nova senha',
    MessageID: `${id}@orkult.test`,
    Inline: [{ ContentID: 'logo' }],
  });
  expect(email?.Text).toContain('http://orkult.test/new-password?t=a-secret');
  expect(email?.HTML).toContain('href="http://orkult.test/new-password?t=a-secret"');
  await vi.waitFor(async () =>
    expect(await rowOf(id)).toMatchObject({
      status: 'sent',
      recipient: null,
      user_id: null,
      token: null,
    }),
  );
});

test('the staff get theirs in Portuguese, with links to the panel, and nobody can turn them off', async () => {
  const to = newAddress();
  const send = (email: StaffEmailRequested['email']) =>
    kafka.send(
      'staff.emails',
      Buffer.from(
        StaffEmailRequested.encode({
          to,
          email,
          expiresAt: new Date(Date.now() + 60_000),
        }).finish(),
      ),
      randomUUID(),
    );
  await send({ $case: 'staffInvited', value: { token: 'a-secret', inviterName: 'Lu [x](/) <b>' } });
  const [invited] = await received(to, 1);
  expect(invited?.Subject).toBe('orkult - Lu [x](/) <b> convidou você para a equipe');
  expect(invited?.HTML).toContain('href="http://admin.orkult.test/access?t=a-secret"');
  expect(invited?.HTML).toContain('Lu [x](/) &lt;b&gt; convidou');
  expect(invited?.Text).not.toContain('unsubscribe');

  await send({ $case: 'staffWrongCode', value: { clientAddress: '203.0.113.7' } });
  const warned = (await received(to, 2)).find(({ Subject }) => Subject.includes('senha'));
  expect(warned?.Text).toContain('do endereço de rede 203.0.113.7.');
});

test('the same event many times, and many events at once, make one e-mail each', async () => {
  const id = randomUUID();
  const to = newAddress();
  const others = Array.from({ length: 50 }, () => randomUUID());

  await Promise.all([
    ...Array.from({ length: 10 }, () => ask({ to }, id)),
    ...others.map((other) => ask({ to }, other)),
  ]);
  await ask({ to }, id);

  await received(to, 51);
  await everythingSent();
  expect(await received(to, 51)).toHaveLength(51);
});

test.each(['421 try again later', '554 not you'])(
  'insists while the mail server turns everyone away: %s',
  async (refusal) => {
    mail.refuseWith(refusal);
    const id = randomUUID();
    const to = await ask({}, id);
    await vi.waitFor(async () => expect((await rowOf(id))?.attempts).toBeGreaterThan(0), 10_000);

    mail.refuseWith(undefined);
    await postgres.pool.query('UPDATE emails SET next_attempt_at = now() WHERE event_id = $1', [
      id,
    ]);

    await received(to, 1);
  },
);

test('gives up on someone the mail server does not know', async () => {
  const id = randomUUID();
  await ask({ to: 'nobody@elsewhere.test' }, id);

  await vi.waitFor(
    async () => expect(await rowOf(id)).toMatchObject({ status: 'given up', recipient: null }),
    10_000,
  );
});

test('does not send what is no longer of use', async () => {
  const id = randomUUID();
  const to = await ask({ expiresAt: new Date(Date.now() - 1) }, id);

  await vi.waitFor(async () => expect((await rowOf(id))?.status).toBe('given up'), 10_000);
  expect(await mail.receivedBy(to)).toEqual([]);
});

test('our own wrong address as the sender does not lose the e-mails', async () => {
  const { port } = await new Promise<{ port: number }>((resolve) => {
    const strict = createServer((client) => {
      client.on('error', () => {});
      client.write('220 strict\r\n');
      client.on('data', (line) =>
        client.write(String(line).startsWith('MAIL') ? '550 not you\r\n' : '250 ok\r\n'),
      );
    })
      .listen(0, '127.0.0.1', () => resolve(strict.address() as { port: number }))
      .unref();
  });
  mail.sendTo(port);
  const id = randomUUID();
  const to = await ask({}, id);
  await vi.waitFor(async () => expect((await rowOf(id))?.attempts).toBeGreaterThan(0), 10_000);
  expect(await rowOf(id)).toMatchObject({ status: 'waiting', recipient: to });

  mail.sendTo(undefined);
  await postgres.pool.query('UPDATE emails SET next_attempt_at = now() WHERE event_id = $1', [id]);
  await received(to, 1);
});

test('an event nobody can read does not hold the ones behind it', async () => {
  const good = Buffer.from(AccountEmailRequested.encode(request()).finish());
  const badUser = request({ userId: 'not a number' });
  await kafka.send('accounts.emails', Buffer.from('not protobuf'), randomUUID());
  await kafka.send('accounts.emails', good, 'not-a-uuid');
  await kafka.send(
    'accounts.emails',
    Buffer.from(AccountEmailRequested.encode(badUser).finish()),
    randomUUID(),
  );
  await kafka.send('accounts.emails', AccountEmailRequested.encode(request()).finish(), null);
  const to = await ask({});

  await received(to, 1);
});

test('when one copy of the service dies, the other takes over its e-mails', async () => {
  const copy = fork('dist/main.js', {
    env: { ...process.env, GRPC_ADDRESS: `127.0.0.1:${await freePort()}` },
    silent: true,
  });
  // Long enough for the two to share the topics.
  await wait(6_000);
  copy.kill('SIGKILL');
  await once(copy, 'exit');

  const to = newAddress();
  await Promise.all(Array.from({ length: 30 }, () => ask({ to })));

  await received(to, 30);
}, 40_000);

test('someone who left Orkult gets nothing else', async () => {
  mail.refuseWith('421 try again later');
  const id = randomUUID();
  await ask({ userId: '31402' }, id);
  await vi.waitFor(async () => expect(await rowOf(id)).toBeDefined(), 10_000);

  const event = { event: { $case: 'deleted' as const, value: { userId: '31402' } } };
  await kafka.send('accounts', Buffer.from(AccountEvent.encode(event).finish()), randomUUID());

  await vi.waitFor(async () => expect(await rowOf(id)).toBeUndefined(), 10_000);
  mail.refuseWith(undefined);

  // Asked for before, read after: the two topics have no order between them.
  const late = await ask({ userId: '31402' });
  const other = await ask({});
  await received(other, 1);
  await wait(1_000);
  expect(await mail.receivedBy(late)).toEqual([]);
});

test('stopping does not wait for the whole line of e-mails', async () => {
  mail.slowDown(500);
  const to = newAddress();
  await Promise.all(Array.from({ length: 60 }, () => ask({ to })));
  await received(to, 1);

  const started = Date.now();
  await testNotifications.stopService();
  expect(Date.now() - started).toBeLessThan(4_000);

  mail.slowDown(0);
  await testNotifications.restart();
  await received(to, 60);
});

test('a friend request is told in the language of whoever receives it, with the name escaped', async () => {
  const id = randomUUID();
  await announceFriends(
    { $case: 'requestSent', value: { fromUserId: '501', toUserId: '502', message: '' } },
    id,
  );

  const [email] = await received('bia@example.com', 1);
  expect(email?.Subject).toBe('orkult - Ana Souza <b> has sent you a friend request');
  expect(email?.HTML).toContain('Ana Souza &lt;b&gt;');
  expect(email?.HTML).toContain('href="http://orkult.test/profile?uid=501"');
  await vi.waitFor(async () =>
    expect(await rowOf(id)).toMatchObject({ status: 'sent', sender_id: null, sender_name: null }),
  );
});

test('an invitation goes to the address typed, in the language chosen', async () => {
  await announceFriends({
    $case: 'invited',
    value: { fromUserId: '502', email: 'dani@example.com', language: 'pt-BR', message: 'vem!' },
  });

  const [email] = await received('dani@example.com', 1);
  expect(email?.Text).toContain('"vem!"');
  expect(email?.Subject).toBe('orkult - Você recebeu um convite para o orkult');
  expect(email?.Text).toContain('http://orkult.test/join');
});

test('a scrap reaches the owner by e-mail, once', async () => {
  const scrapId = randomUUID();
  await announceScrap({ scrapId, ownerId: '502', authorId: '501' });
  await announceScrap({ scrapId, ownerId: '502', authorId: '501' });

  const scrapEmails = async () =>
    (await mail.receivedBy('bia@example.com')).filter(({ Subject }) => Subject.includes('scrap'));
  const [email] = await vi.waitFor(async () => {
    const found = await scrapEmails();
    expect(found).not.toEqual([]);
    return found;
  }, 20_000);
  expect(email?.Subject).toBe('orkult - Ana Souza <b> has left you a scrap');
  expect(email?.Text).toContain('http://orkult.test/scraps');
  await everythingSent();
  expect(await scrapEmails()).toHaveLength(1);
});

test('a testimonial waiting for an answer reaches the owner by e-mail, once', async () => {
  const id = randomUUID();
  const written = TestimonialsEvent.encode({
    event: { $case: 'written', value: { testimonialId: id, authorId: '501', ownerId: '502' } },
  }).finish();
  await kafka.send('testimonials', written, id);
  await kafka.send('testimonials', written, id);

  const testimonialEmails = async () =>
    (await mail.receivedBy('bia@example.com')).filter(({ Subject }) =>
      Subject.includes('testimonial'),
    );
  const [email] = await vi.waitFor(async () => {
    const found = await testimonialEmails();
    expect(found).not.toEqual([]);
    return found;
  }, 20_000);
  expect(email?.Subject).toBe('orkult - Ana Souza <b> has written a testimonial about you');
  expect(email?.Text).toContain('http://orkult.test/testimonials');
  await everythingSent();
  expect(await testimonialEmails()).toHaveLength(1);
});

test('a match reaches each of the two once, in their own language', async () => {
  for (const [userId, matchId] of [
    ['505', '506'],
    ['506', '505'],
  ] as const) {
    const id = randomUUID();
    const matched = CrushEvent.encode({
      event: { $case: 'matched', value: { userId, matchId } },
    }).finish();
    await kafka.send('profiles.crushes', matched, id);
    await kafka.send('profiles.crushes', matched, id);
  }

  const crushEmails = async (address: string) =>
    (await mail.receivedBy(address)).filter(
      ({ Subject }) => Subject.includes('paqueras') || Subject.includes('crush lists'),
    );
  const [ana] = await vi.waitFor(async () => {
    const found = await crushEmails('dani@example.com');
    expect(found).not.toEqual([]);
    return found;
  }, 20_000);
  expect(ana?.Subject).toBe('orkult - você e Gus Hart estão nas paqueras um do outro');
  expect(ana?.Text).toContain('http://orkult.test/profile?uid=506');
  await everythingSent();
  expect(await crushEmails('dani@example.com')).toHaveLength(1);
  expect((await crushEmails('gus@example.com')).map(({ Subject }) => Subject)).toEqual([
    'orkult - you and Dani Moura have each other on your crush lists',
  ]);
});

test('a teaser carries its words as text, never as HTML or a link, and they are erased once sent', async () => {
  const id = randomUUID();
  const text = 'You + me = <3 [click](http://evil.test)';
  await kafka.send(
    'profiles.crushes',
    CrushEvent.encode({
      event: { $case: 'teaserSent', value: { fromId: '501', toId: '506', text } },
    }).finish(),
    id,
  );

  const [email] = await vi.waitFor(async () => {
    const found = (await mail.receivedBy('gus@example.com')).filter(({ Subject }) =>
      Subject.includes('teaser'),
    );
    expect(found).not.toEqual([]);
    return found;
  }, 20_000);
  expect(email?.Subject).toBe('orkult - Ana Souza <b> has sent you a teaser');
  expect(email?.Text).toContain(`"${text}"`);
  expect(email?.HTML).toContain('"You + me = &lt;3 [click](http://evil.test)"');
  expect(email?.HTML).not.toContain('href="http://evil.test"');
  expect(email?.HTML).toContain('Ana Souza &lt;b&gt;');
  await vi.waitFor(async () =>
    expect(await rowOf(id)).toMatchObject({ status: 'sent', message: null, sender_name: null }),
  );
});

test('no e-mail for a scrap from someone ignored, nor for one on your own page', async () => {
  await announceScrap({ scrapId: randomUUID(), ownerId: '504', authorId: '501', hidden: true });
  await announceScrap({ scrapId: randomUUID(), ownerId: '504', authorId: '504' });
  const other = await ask({});

  await received(other, 1);
  await everythingSent();
  expect(await mail.receivedBy('edu@example.com')).toEqual([]);
});

test('nothing goes about someone without a profile, nor to someone who left', async () => {
  await announceFriends({
    $case: 'requestSent',
    value: { fromUserId: '503', toUserId: '501', message: '' },
  });
  await announceFriends({
    $case: 'requestSent',
    value: { fromUserId: '502', toUserId: '599', message: '' },
  });
  const other = await ask({});

  await received(other, 1);
  await wait(1_000);
  expect(await mail.receivedBy('ana@example.com')).toEqual([]);
});

test('someone tagged on a photo is sent to that photo, once, however often tagged', async () => {
  const photoId = randomUUID();
  const tagged = MediaEvent.encode({
    event: {
      $case: 'tagged',
      value: { photoId, ownerId: '504', personId: '502', taggerId: '501' },
    },
  }).finish();
  // Tagged, untagged and tagged again: each time a new event.
  await kafka.send('media', tagged);
  await kafka.send('media', tagged);

  const [email] = await vi.waitFor(async () => {
    const found = (await mail.receivedBy('bia@example.com')).filter(({ Subject }) =>
      Subject.includes('tagged'),
    );
    expect(found).not.toEqual([]);
    return found;
  }, 20_000);
  expect(email?.Subject).toBe('orkult - Ana Souza <b> has tagged you in a photo');
  expect(email?.Text).toContain(`http://orkult.test/photo?pid=${photoId}`);
  await wait(1_000);
  const all = await mail.receivedBy('bia@example.com');
  expect(all.filter(({ Text }) => Text.includes(photoId))).toHaveLength(1);
});

test("a shared album sends each address its own link, in the owner's language, once", async () => {
  const [tia, primo] = [newAddress(), newAddress()];
  const shared = AlbumShared.encode({
    ownerId: '501',
    albumId: randomUUID(),
    message: 'Olha <a href="http://evil.test">aqui</a>',
    sharedWith: [
      { address: tia, linkKey: 'key-of-tia', shareId: randomUUID() },
      { address: primo, linkKey: 'key-of-primo', shareId: randomUUID() },
    ],
  }).finish();
  await kafka.send('media.shares', shared);
  await kafka.send('media.shares', shared);

  await received(tia, 1);
  await received(primo, 1);
  await everythingSent();
  const [toTia] = await mail.receivedBy(tia);
  const [toPrimo] = await mail.receivedBy(primo);
  expect(await mail.receivedBy(tia)).toHaveLength(1);
  // No name in the subject: the address may belong to anyone.
  expect(toTia?.Subject).toBe('orkult - Um álbum de fotos foi compartilhado com você');
  expect(toTia?.Text).toContain('http://orkult.test/album?k=key-of-tia');
  expect(toTia?.Text).not.toContain('key-of-primo');
  expect(toPrimo?.Text).toContain('http://orkult.test/album?k=key-of-primo');
  expect(toTia?.HTML).not.toContain('href="http://evil.test"');
});

test('the link into a validated community goes to the address typed, once, naming nobody', async () => {
  const address = newAddress();
  const asked = ValidationAsked.encode({
    userId: '501',
    communityId: '1234567890123456789',
    communityName: 'Turma <b>2008</b>',
    address,
    token: 'secret-of-ana',
  }).finish();
  // The same event read twice, as after a restart: the same id both times.
  const id = randomUUID();
  await kafka.send('communities.validations', asked, id);
  await kafka.send('communities.validations', asked, id);

  await received(address, 1);
  await everythingSent();
  const all = await mail.receivedBy(address);
  expect(all).toHaveLength(1);
  const [email] = all;
  expect(email?.Subject).toBe('orkult - confirme seu e-mail para participar da comunidade');
  expect(email?.Text).toContain('"Turma <b>2008</b>"');
  expect(email?.Text).toContain('http://orkult.test/community/validate?t=secret-of-ana');
  expect(email?.Text).not.toContain('Ana');
  expect(email?.HTML).not.toContain('<b>2008');
});

test('each reporter hears that the staff decided, once, in their language, never what was done', async () => {
  const closed = (acted: boolean) =>
    ModerationEvent.encode({
      event: {
        $case: 'closed',
        value: {
          kind: ContentKind.CONTENT_KIND_COMMUNITY,
          reporterIds: ['508', '509', '508'],
          acted,
        },
      },
    }).finish();
  const id = randomUUID();
  await kafka.send('moderation', closed(true), id);
  await kafka.send('moderation', closed(true), id);
  await kafka.send('moderation', closed(false));

  const [ivy, joao] = await Promise.all([
    received('ivy@example.com', 2),
    received('joao@example.com', 2),
  ]);
  await everythingSent();
  expect(await mail.receivedBy('ivy@example.com')).toHaveLength(2);
  expect(ivy.map(({ Subject }) => Subject)).toEqual([
    'orkult - your report was reviewed',
    'orkult - your report was reviewed',
  ]);
  const english = ivy.map(({ Text }) => Text).join('\n');
  expect(english).toContain(
    'We reviewed your report of a community and took the appropriate action',
  );
  expect(english).toContain('We reviewed your report of a community and found nothing');
  expect(english).toContain('http://orkult.test/safety');
  const portuguese = joao.map(({ Text }) => Text).join('\n');
  expect(portuguese).toContain(
    'Analisamos a sua denúncia de uma comunidade e tomamos as medidas cabíveis',
  );
  expect(portuguese).toContain(
    'Analisamos a sua denúncia de uma comunidade e não encontramos nada',
  );
});

test('a paragraph of the message alone is left out when there is none', () => {
  const { text } = writeEmail(
    {
      kind: 'albumShared',
      language: 'en',
      token: 'k',
      senderId: '501',
      senderName: 'Ana',
      message: null,
    },
    'http://orkult.test',
  );
  expect(text).not.toContain('""');
  expect(text).toContain('Ana has shared an orkult photo album with you.');
});

test.each(languages)('every e-mail in %s has only complete links', (language) => {
  for (const kind of Object.keys(texts[language]) as (keyof (typeof texts)['en'])[]) {
    const { text, html } = writeEmail(
      { kind, language, token: 'a-secret', senderId: '501', senderName: 'Ana', message: 'Hi' },
      'http://orkult.test',
    );
    expect(text).not.toMatch(/[[\]{}]/);
    expect(html).toMatch(/href="http:\/\/orkult\.test\//);
  }
});

let addresses = 0;
function newAddress(): string {
  addresses += 1;
  return `person${addresses}@example.com`;
}

function request(changes: Partial<AccountEmailRequested> = {}): AccountEmailRequested {
  return {
    to: newAddress(),
    language: 'pt-BR',
    userId: undefined,
    expiresAt: new Date(Date.now() + 60_000),
    email: { $case: 'passwordChanged', value: {} },
    ...changes,
  };
}

async function announceFriends(event: NonNullable<FriendsEvent['event']>, id?: string) {
  await kafka.send('friends', FriendsEvent.encode({ event }).finish(), id);
}

async function announceScrap(scrap: {
  scrapId: string;
  ownerId: string;
  authorId: string;
  hidden?: boolean;
}): Promise<void> {
  const sent = {
    text: 'oi',
    rootId: scrap.scrapId,
    sentAt: Date.now(),
    rich: false,
    hidden: false,
    ...scrap,
  };
  await kafka.send(
    'scraps',
    ScrapsEvent.encode({ event: { $case: 'sent', value: sent } }).finish(),
    scrap.scrapId,
  );
}

async function ask(
  changes: Partial<AccountEmailRequested>,
  id: string = randomUUID(),
): Promise<string> {
  const asked = request(changes);
  await kafka.send(
    'accounts.emails',
    Buffer.from(AccountEmailRequested.encode(asked).finish()),
    id,
  );
  return asked.to;
}

async function received(address: string, count: number) {
  return vi.waitFor(async () => {
    const emails = await mail.receivedBy(address);
    expect(emails.length).toBeGreaterThanOrEqual(count);
    return emails;
  }, 20_000);
}

async function everythingSent(): Promise<void> {
  await vi.waitFor(async () => {
    const { rowCount } = await postgres.pool.query("SELECT FROM emails WHERE status = 'waiting'");
    expect(rowCount).toBe(0);
  }, 10_000);
}

async function rowOf(id: string) {
  const { rows } = await postgres.pool.query('SELECT * FROM emails WHERE event_id = $1', [id]);
  return rows[0];
}

/** The token of the link "não quero mais", as the e-mail carries it. */
function stopTokenOf(text: string): string {
  const found = /\/unsubscribe\?t=([^\s)]+)/.exec(text)?.[1];
  if (!found) throw new Error('no link to turn the e-mail off');
  return decodeURIComponent(found);
}

test('an invitation to an event goes to each guest, once, in their language; a cancellation too', async () => {
  const eventId = randomUUID();
  const event = {
    eventId,
    ownerId: '501',
    title: 'Churrasco <i>',
    privacy: Privacy.PRIVACY_OPEN,
    date: '2026-12-27',
    time: '13:00',
  };
  const announce = (announcement: NonNullable<EventsAnnouncement['announcement']>) =>
    kafka.send(
      'events',
      EventsAnnouncement.encode({ announcement }).finish(),
      randomUUID(),
      `event:${eventId}`,
    );
  await announce({ $case: 'invited', value: { event, guestIds: ['502', '505'] } });
  await announce({ $case: 'invited', value: { event, guestIds: ['502'] } });

  const [toBia] = await vi.waitFor(async () => {
    const found = (await mail.receivedBy('bia@example.com')).filter(({ Subject }) =>
      Subject.includes('invited you to an event'),
    );
    expect(found).not.toEqual([]);
    return found;
  }, 20_000);
  expect(toBia?.Subject).toBe('orkult - Ana Souza <b> has invited you to an event');
  expect(toBia?.Text).toContain('"Churrasco <i>"');
  expect(toBia?.HTML).not.toContain('<i>');
  expect(toBia?.Text).toContain(`http://orkult.test/event?id=${eventId}`);
  const [toDani] = await vi.waitFor(async () => {
    const found = (await mail.receivedBy('dani@example.com')).filter(({ Subject }) =>
      Subject.includes('convidou você para um evento'),
    );
    expect(found).not.toEqual([]);
    return found;
  }, 20_000);
  expect(toDani?.Text).toContain('para não receber mais este tipo de e-mail');

  // Dani turns event e-mails off with the link: the cancellation reaches Bia only.
  await testNotifications.unsubscribe({ token: stopTokenOf(toDani?.Text ?? '') });
  const { settings } = await testNotifications.getSettings({ userId: '505' });
  expect(settings?.emails.find(({ kind }) => kind === EmailKind.EMAIL_KIND_EVENTS)?.wanted).toBe(
    false,
  );
  // Only the privacy changed: nothing for guests to be told of.
  await announce({
    $case: 'changed',
    value: { event, guestIds: ['502', '505'], goingIds: [], told: false },
  });
  await announce({
    $case: 'cancelled',
    value: { event, guestIds: ['502', '505'], goingIds: [] },
  });
  await vi.waitFor(async () => {
    const found = (await mail.receivedBy('bia@example.com')).filter(({ Subject }) =>
      Subject.includes('was cancelled'),
    );
    expect(found.map(({ Subject }) => Subject)).toEqual([
      'orkult - the event "Churrasco <i>" was cancelled',
    ]);
  }, 20_000);
  await everythingSent();
  const toDaniNow = await mail.receivedBy('dani@example.com');
  expect(toDaniNow.filter(({ Subject }) => Subject.includes('evento'))).toHaveLength(1);
  expect(
    (await mail.receivedBy('bia@example.com')).filter(({ Subject }) =>
      Subject.includes('invited you to an event'),
    ),
  ).toHaveLength(1);
  expect(
    (await mail.receivedBy('bia@example.com')).filter(({ Subject }) =>
      Subject.includes('has changed'),
    ),
  ).toEqual([]);
});

test('a new account gets every e-mail but "amizade aprovada", until it chooses', async () => {
  const { settings } = await testNotifications.getSettings({ userId: '507' });
  expect(settings?.emails.map(({ wanted }) => wanted)).toEqual([
    true,
    true,
    false,
    true,
    true,
    true,
    true,
    true,
    false,
    false,
  ]);
  // As a message on Orkult, only a new fan and an invitation to a community, as in 2008.
  expect(settings?.scrapAlerts).toBe(true);
  expect(settings?.emails.filter(({ byMessage }) => byMessage).map(({ kind }) => kind)).toEqual([
    EmailKind.EMAIL_KIND_FAN,
    EmailKind.EMAIL_KIND_COMMUNITY_INVITE,
  ]);
  await announceFriends({ $case: 'created', value: { requesterId: '507', accepterId: '501' } });
  await settleEmails();
  expect(await mail.receivedBy('hal@example.com')).toEqual([]);

  await testNotifications.saveEmailSettings({
    userId: '507',
    emails: [{ kind: EmailKind.EMAIL_KIND_FRIEND_ACCEPTED, wanted: true, byMessage: false }],
    scrapAlerts: true,
  });
  await announceFriends({ $case: 'created', value: { requesterId: '507', accepterId: '501' } });
  const [email] = await received('hal@example.com', 1);
  expect(email?.Subject).toBe('orkult - Ana Souza <b> has accepted your friend request');
  expect(email?.Text).toContain('to stop getting this kind of e-mail');
});

test('a notice goes to the inbox of Orkult once per cause, only to whoever wants it so', async () => {
  const notices = await kafka.watch('messages.notices');
  const seen: NoticeSent[] = [];
  const arrived = () => {
    seen.push(...notices().map(({ value }) => NoticeSent.decode(value)));
    return seen;
  };
  const becomeFan = (idolId: string) =>
    kafka.send(
      'profiles',
      ProfileEvent.encode({
        event: { $case: 'fanAdded', value: { fanId: '501', idolId } },
      }).finish(),
      randomUUID(),
    );
  const toldForGood = async () =>
    (await postgres.pool.query('SELECT FROM told_once WHERE user_id = 502')).rowCount ?? 0;
  const before = await toldForGood();
  await becomeFan('502');
  await vi.waitFor(() => expect(arrived()).toHaveLength(1), 20_000);
  expect(seen[0]).toMatchObject({ senderId: '501', recipientId: '502', kind: 'fan' });

  // A fan again, months later, with the notice itself long gone: told already. Dani wants
  // teasers as messages too, and no word of fans.
  await vi.waitFor(async () => expect(await toldForGood()).toBe(before + 1));
  await postgres.pool.query('DELETE FROM notices');
  await becomeFan('502');
  await testNotifications.saveEmailSettings({
    userId: '505',
    emails: [
      { kind: EmailKind.EMAIL_KIND_FAN, wanted: false, byMessage: false },
      { kind: EmailKind.EMAIL_KIND_TEASER, wanted: false, byMessage: true },
    ],
    scrapAlerts: false,
  });
  expect((await testNotifications.getSettings({ userId: '505' })).settings?.scrapAlerts).toBe(
    false,
  );
  await becomeFan('505');
  await kafka.send(
    'profiles.crushes',
    CrushEvent.encode({
      event: { $case: 'teaserSent', value: { fromId: '501', toId: '505', text: 'oi [x](/)' } },
    }).finish(),
    randomUUID(),
  );
  await vi.waitFor(() => expect(arrived()).toHaveLength(2), 20_000);
  await settleEmails();
  expect(arrived()).toHaveLength(2);
  expect(seen[1]).toMatchObject({ recipientId: '505', kind: 'teaser', detail: 'oi [x](/)' });
});

test('an invitation to a community reaches each friend once from whoever invites them', async () => {
  const notices = await kafka.watch('messages.notices');
  const seen: NoticeSent[] = [];
  const invite = (inviterId: string) =>
    kafka.send(
      'communities.invitations',
      CommunityInvitation.encode({
        communityId: '77',
        communityName: 'Eu [i]odeio[/i] acordar cedo',
        inviterId,
        userIds: ['502'],
      }).finish(),
      randomUUID(),
    );
  const about = () => {
    seen.push(
      ...notices()
        .map(({ value }) => NoticeSent.decode(value))
        .filter(({ kind }) => kind === 'communityInvite'),
    );
    return seen;
  };
  await invite('501');
  await invite('501');
  await invite('507');
  await vi.waitFor(() => expect(about()).toHaveLength(2), 20_000);
  await settleEmails();
  expect(about()).toHaveLength(2);
  expect(seen[0]).toMatchObject({
    senderId: '501',
    recipientId: '502',
    target: '77',
    detail: 'Eu [i]odeio[/i] acordar cedo',
  });
});

test('one e-mail an hour of each kind, however many arrive at once', async () => {
  const scrapsTo = async (ownerId: string, count: number) =>
    Promise.all(
      Array.from({ length: count }, () =>
        announceScrap({ scrapId: randomUUID(), ownerId, authorId: '501' }),
      ),
    );
  const scrapEmails = async () =>
    (await mail.receivedBy('dani@example.com')).filter(({ Subject }) => Subject.includes('recado'));
  await scrapsTo('505', 5);
  await settleEmails();
  expect(await scrapEmails()).toHaveLength(1);

  // An hour later.
  await postgres.pool.query("UPDATE email_limits SET last_at = now() - interval '61 minutes'");
  await scrapsTo('505', 2);
  await settleEmails();
  expect(await scrapEmails()).toHaveLength(2);
});

test('the link of an e-mail turns its kind off, and a changed link turns nothing off', async () => {
  const photoId = randomUUID();
  await kafka.send(
    'media',
    MediaEvent.encode({
      event: {
        $case: 'tagged',
        value: { photoId, ownerId: '501', personId: '506', taggerId: '501' },
      },
    }).finish(),
  );
  const [email] = await vi.waitFor(async () => {
    const found = (await mail.receivedBy('gus@example.com')).filter(({ Subject }) =>
      Subject.includes('tagged'),
    );
    expect(found).not.toEqual([]);
    return found;
  }, 20_000);
  const token = stopTokenOf(email?.Text ?? '');

  const changed = token.replace('photoTag', 'scrap');
  expect(await testNotifications.unsubscribe({ token: changed })).toEqual({
    result: { $case: 'invalid', value: true },
  });
  expect(await testNotifications.unsubscribe({ token })).toEqual({
    result: { $case: 'turnedOff', value: EmailKind.EMAIL_KIND_PHOTO_TAG },
  });
  const { settings } = await testNotifications.getSettings({ userId: '506' });
  expect(settings?.emails.find(({ kind }) => kind === EmailKind.EMAIL_KIND_PHOTO_TAG)?.wanted).toBe(
    false,
  );

  // A link outlives its account: once Contas no longer knows the person, it turns nothing off.
  const person = people['506'];
  testNotifications.forget('506');
  try {
    expect(await testNotifications.unsubscribe({ token })).toEqual({
      result: { $case: 'invalid', value: true },
    });
  } finally {
    if (person) people['506'] = person;
  }
});

test('someone outside Orkult stops every invitation to the address with its link', async () => {
  const address = newAddress();
  const invite = () =>
    announceFriends({
      $case: 'invited',
      value: { fromUserId: '502', email: address, language: 'en', message: '' },
    });
  await invite();
  const [email] = await received(address, 1);
  expect(email?.Text).not.toContain('""');

  expect(await testNotifications.unsubscribe({ token: stopTokenOf(email?.Text ?? '') })).toEqual({
    result: { $case: 'addressBlocked', value: true },
  });
  await invite();
  // The same mailbox under another tag.
  const tagged = address.replace('@', '+outra@');
  await announceFriends({
    $case: 'invited',
    value: { fromUserId: '502', email: tagged, language: 'en', message: '' },
  });
  await settleEmails();
  expect(await mail.receivedBy(address)).toHaveLength(1);
  expect(await mail.receivedBy(tagged)).toEqual([]);
});

test('the e-mails of an account never wait behind other news that cannot be handled yet', async () => {
  testNotifications.contasAnswers(false);
  try {
    await announceFriends({
      $case: 'requestSent',
      value: { fromUserId: '501', toUserId: '502', message: '' },
    });
    await received(await ask({}), 1);
  } finally {
    testNotifications.contasAnswers(true);
  }
  await settleEmails();
});

test('choices sent from a page left open do not come back after the account is erased', async () => {
  const userId = '31499';
  await testNotifications.saveUpdateSettings({
    userId,
    hideMyUpdates: true,
    hideFriendsUpdates: true,
  });
  const event = { event: { $case: 'deleted' as const, value: { userId } } };
  await kafka.send('accounts', Buffer.from(AccountEvent.encode(event).finish()), randomUUID());
  const kept = async () =>
    (
      await testNotifications.postgres.pool.query(
        `SELECT FROM settings WHERE user_id = $1
         UNION ALL SELECT FROM email_choices WHERE user_id = $1`,
        [userId],
      )
    ).rowCount;
  await vi.waitFor(async () => expect(await kept()).toBe(0), 10_000);

  await testNotifications.saveUpdateSettings({
    userId,
    hideMyUpdates: true,
    hideFriendsUpdates: true,
  });
  await testNotifications.chooseUpdatesGroup({ userId, groupId: undefined });
  const { settings } = await testNotifications.getSettings({ userId });
  await testNotifications.saveEmailSettings({
    userId,
    emails: settings?.emails ?? [],
    scrapAlerts: false,
  });
  expect(await kept()).toBe(0);
});

/**
 * Every e-mail asked for so far went out. Events of other topics have no order with the marker,
 * so they get a moment more, as the other tests give them.
 */
async function settleEmails(): Promise<void> {
  const marker = await ask({});
  await received(marker, 1);
  await wait(1_500);
  await everythingSent();
}
