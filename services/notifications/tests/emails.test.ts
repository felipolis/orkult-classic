import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import type { INestMicroservice } from '@nestjs/common';
import { languages } from '@orkult/contracts/account-rules';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { AccountEmailRequested, AccountEvent } from '@orkult/contracts/accounts-events';
import { FriendsEvent } from '@orkult/contracts/friends-events';
import { AlbumShared, MediaEvent } from '@orkult/contracts/media-events';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { CrushEvent } from '@orkult/contracts/profiles-events';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { TestimonialsEvent } from '@orkult/contracts/testimonials-events';
import { runService } from '@orkult/service-kit';
import { freePort, startFakeService, startKafka, startPostgres } from '@orkult/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { texts } from '../src/emails/texts.js';
import { writeEmail } from '../src/emails/write-email.js';
import { NotificationsModule } from '../src/notifications.module.js';
import { startMailServer } from './support/mail-server.js';

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let kafka: Awaited<ReturnType<typeof startKafka>>;
let mail: Awaited<ReturnType<typeof startMailServer>>;
let service: INestMicroservice;
let contas: Awaited<ReturnType<typeof startFakeService>>;
let perfil: Awaited<ReturnType<typeof startFakeService>>;

/**
 * Who exists, as Contas and Perfil would say: Bia, Edu and Gus speak English, Caio has no profile.
 * Dani and Gus are for paqueras and teasers only.
 */
const people: Record<string, { email: string; language: string; name?: [string, string] }> = {
  '501': { email: 'ana@example.com', language: 'pt-BR', name: ['Ana', 'Souza <b>'] },
  '502': { email: 'bia@example.com', language: 'en', name: ['Bia', 'Lima'] },
  '503': { email: 'caio@example.com', language: 'pt-BR' },
  '504': { email: 'edu@example.com', language: 'en', name: ['Edu', 'Reis'] },
  '505': { email: 'dani@example.com', language: 'pt-BR', name: ['Dani', 'Moura'] },
  '506': { email: 'gus@example.com', language: 'en', name: ['Gus', 'Hart'] },
};

beforeAll(async () => {
  [postgres, kafka, mail] = await Promise.all([
    startPostgres(),
    startKafka(
      'accounts',
      'accounts.emails',
      'friends',
      'media',
      'media.shares',
      'profiles.crushes',
      'scraps',
      'testimonials',
    ),
    startMailServer(),
  ]);
  [contas, perfil] = await Promise.all([
    startFakeService<AccountsServer>(AccountsService, {
      getAccount: async ({ userId }) => {
        const person = people[userId];
        return { account: person && { userId, email: person.email, language: person.language } };
      },
    }),
    startFakeService<ProfilesServer>(ProfilesService, {
      getCards: async ({ userIds }) => ({
        cards: userIds.flatMap((userId) => {
          const name = people[userId]?.name;
          return name ? [{ userId, firstName: name[0], lastName: name[1] }] : [];
        }),
      }),
    }),
  ]);
  Object.assign(process.env, {
    DATABASE_URL: postgres.url,
    KAFKA_BROKERS: kafka.address,
    SMTP_URL: mail.url,
    MAIL_FROM: 'orkult <noreply@orkult.local>',
    SITE_URL: 'http://orkult.test',
    GRPC_ADDRESS: `127.0.0.1:${await freePort()}`,
    ACCOUNTS_ADDRESS: contas.address,
    PROFILES_ADDRESS: perfil.address,
  });
  service = await runService(NotificationsModule);
}, 120_000);

afterAll(async () => {
  await service.close();
  await Promise.all([postgres.stop(), kafka.stop(), mail.stop(), contas.stop(), perfil.stop()]);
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
  await service.close();
  expect(Date.now() - started).toBeLessThan(4_000);

  mail.slowDown(0);
  service = await runService(NotificationsModule);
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
    value: { fromUserId: '502', email: 'dani@example.com', language: 'pt-BR' },
  });

  const [email] = await received('dani@example.com', 1);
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
