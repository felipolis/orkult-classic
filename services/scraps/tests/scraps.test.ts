import { randomUUID } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { Reach } from '@orkult/contracts/friends';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { SCRAPS_IN_A_ROW } from '@orkult/contracts/scrap-rules';
import { type Privacy, type Scrap, SendDenial } from '@orkult/contracts/scraps';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { CounterCheck } from '../src/lifecycle/counter-check.js';
import { startScraps, type TestScraps } from './support/scraps.js';

/** The first event waits for Kafka to hand the topics to the service. */
const READ_WITHIN_MS = 30_000;

let testScraps: TestScraps;

beforeAll(async () => {
  testScraps = await startScraps();
}, 240_000);

afterAll(async () => {
  await testScraps?.stop();
});

describe('leaving a scrap', () => {
  test('it is on top of the page, counted, and announced under the owner', async () => {
    const [ana, bia] = people(2);
    testScraps.announced();

    const scrap = await sent(ana, bia, '[red]Biaaa[/red], saudade!! [b]sábado[/b] [:)]');

    expect(scrap.html).toBe(
      '<span class="scrap-red">Biaaa</span>, saudade!! <b>sábado</b> <img class="smiley" src="/img/smileys/smile.png" alt="[:)]" />',
    );
    const page = await newest(bia, bia);
    expect(page.scraps.map(({ id }) => id)).toEqual([scrap.id]);
    expect(page.total).toBe(1);
    await vi.waitFor(() =>
      expect(testScraps.announced()).toEqual([
        expect.objectContaining({
          key: bia,
          id: scrap.id,
          event: expect.objectContaining({ $case: 'sent' }),
        }),
      ]),
    );
  });

  test('what a stranger types is shown as text, and HTML from a stranger is refused', async () => {
    const [ana, bia] = people(2);
    const scrap = await sent(ana, bia, '1 < 2 & "3" > 2\nlinha 2');
    expect(scrap.html).toBe('1 &lt; 2 &amp; "3" &gt; 2<br />linha 2');
    expect(await denial(ana, bia, 'oi <script>alert(1)</script>')).toBe(
      SendDenial.SEND_DENIAL_RICH_ONLY_FOR_FRIENDS,
    );
  });

  test('HTML only between friends, and only what is harmless', async () => {
    const [ana, bia] = people(2);
    expect(await denial(ana, bia, '<b>oi</b>')).toBe(SendDenial.SEND_DENIAL_RICH_ONLY_FOR_FRIENDS);

    testScraps.befriend(ana, bia);
    const scrap = await sent(
      ana,
      bia,
      '<b onclick="x()">oi</b><script>alert(1)</script><a href="javascript:x()">a</a>' +
        '<object><embed src="http://www.youtube.com/v/dQw4w9WgXcQ&hl=pt-br"></embed></object>' +
        '<img src="http://elsewhere.example/spy.gif">',
    );
    expect(scrap.html).toBe(
      '<b>oi</b><a rel="nofollow noopener noreferrer ugc" target="_blank">a</a>' +
        '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" width="425" height="344" title="YouTube" allowfullscreen></iframe>',
    );
  });

  test('codes inside a tag stay as they were typed', async () => {
    const [ana, bia] = people(2);
    testScraps.befriend(ana, bia);
    const scrap = await sent(ana, bia, '<a href="http://example.com/[:)]">olha [:)]</a>');
    expect(scrap.html).toBe(
      '<a href="http://example.com/[:)]" rel="nofollow noopener noreferrer ugc" target="_blank">' +
        'olha <img class="smiley" src="/img/smileys/smile.png" alt="[:)]" /></a>',
    );
  });

  test('the preview is made by the same code', async () => {
    const [ana, bia] = people(2);
    const { outcome } = await testScraps.previewScrap({
      authorId: ana,
      ownerId: bia,
      text: '[b]oi[/b] [;)]',
    });
    expect(outcome).toEqual({
      $case: 'html',
      value: '<b>oi</b> <img class="smiley" src="/img/smileys/wink.png" alt="[;)]" />',
    });
  });

  test('empty, too long, or to someone without a profile is refused', async () => {
    const [ana, bia] = people(2);
    expect(await denial(ana, bia, '   ')).toBe(SendDenial.SEND_DENIAL_EMPTY);
    expect(await denial(ana, bia, 'a'.repeat(1_025))).toBe(SendDenial.SEND_DENIAL_TOO_LONG);
    expect(await denial(ana, '999999', 'oi')).toBe(SendDenial.SEND_DENIAL_NO_PROFILE);
    await expect(
      testScraps.sendScrap({ authorId: ana, ownerId: bia, text: 'oi', sendKey: 'not-a-uuid' }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});

describe('adicionar foto', () => {
  test('a photo goes with the scrap, with text or alone, wherever the scrap is shown', async () => {
    const [ana, bia] = people(2);
    const photoId = testScraps.scrapPhoto(ana);
    const send = (text: string) =>
      testScraps.sendScrap({ authorId: ana, ownerId: bia, text, sendKey: randomUUID(), photoId });

    const { outcome: alone } = await send('  ');
    const { outcome: withText } = await send('olha só');
    expect(alone).toMatchObject({ $case: 'scrap', value: { html: '', photoId } });
    expect(withText).toMatchObject({ $case: 'scrap', value: { photoId } });

    const page = await newest(bia, bia);
    expect(page.scraps.map((scrap) => scrap.photoId)).toEqual([photoId, photoId]);
    const rootId = page.scraps[0]?.rootId ?? '';
    const { scraps } = await testScraps.getConversation({ viewerId: bia, rootId });
    expect(scraps[0]?.photoId).toBe(photoId);
    // Without a photo, a scrap still needs its text.
    expect(await denial(ana, bia, '  ')).toBe(SendDenial.SEND_DENIAL_EMPTY);
  });

  test('only a photo of its author, for scraps, goes with a scrap', async () => {
    const [ana, bia] = people(2);
    const send = async (photoId: string) =>
      (
        await testScraps.sendScrap({
          authorId: ana,
          ownerId: bia,
          text: 'oi',
          sendKey: randomUUID(),
          photoId,
        })
      ).outcome;
    const noPhoto = { $case: 'denial', value: SendDenial.SEND_DENIAL_NO_PHOTO };
    expect(await send(testScraps.scrapPhoto(bia))).toEqual(noPhoto);
    expect(await send(randomUUID())).toEqual(noPhoto);
    expect((await newest(bia, bia)).scraps).toEqual([]);
  });

  test('a key is for one photo too', async () => {
    const [ana, bia] = people(2);
    const sendKey = randomUUID();
    const send = (photoId: string) =>
      testScraps.sendScrap({ authorId: ana, ownerId: bia, text: 'oi', sendKey, photoId });
    await send(testScraps.scrapPhoto(ana));
    await expect(send(testScraps.scrapPhoto(ana))).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });
});

describe('one scrap per send', () => {
  test('ten tries with the same key, at once, make one scrap counted once', async () => {
    const [ana, bia] = people(2);
    const sendKey = randomUUID();

    const answers = await Promise.all(
      Array.from({ length: 10 }, () =>
        testScraps.sendScrap({ authorId: ana, ownerId: bia, text: 'oi', sendKey }),
      ),
    );

    const ids = new Set(
      answers.map(({ outcome }) => outcome?.$case === 'scrap' && outcome.value.id),
    );
    expect(ids.size).toBe(1);
    const page = await newest(bia, bia);
    expect(page.scraps).toHaveLength(1);
    expect(page.total).toBe(1);
  });

  test('a key is for one scrap: used for another page or text, it is refused', async () => {
    const [ana, bia, caio] = people(3);
    const sendKey = randomUUID();
    await testScraps.sendScrap({ authorId: ana, ownerId: ana, text: 'na minha', sendKey });

    for (const other of [
      { ownerId: caio, text: 'na minha' },
      { ownerId: ana, text: 'outro texto' },
      { ownerId: bia, text: 'oi' },
    ]) {
      await expect(
        testScraps.sendScrap({ authorId: ana, ...other, sendKey }),
      ).rejects.toMatchObject({
        code: status.INVALID_ARGUMENT,
      });
    }
    expect((await newest(caio, caio)).scraps).toEqual([]);
  });

  test('many people writing at once are all counted', async () => {
    const [owner] = people(1);
    const writers = people(20);
    await Promise.all(writers.map((writer) => sent(writer, owner, 'oi')));
    expect((await testScraps.countScraps({ ownerId: owner, viewerId: owner })).total).toBe(20);
  });

  test('while Kafka does not answer, nothing is written; the same key later makes one scrap', async () => {
    const [ana, bia] = people(2);
    const sendKey = randomUUID();
    testScraps.kafka.pause();
    try {
      await expect(
        testScraps.sendScrap({ authorId: ana, ownerId: bia, text: 'enviando…', sendKey }),
      ).rejects.toMatchObject({ code: status.UNAVAILABLE });
      expect((await newest(bia, bia)).scraps).toEqual([]);
    } finally {
      testScraps.kafka.resume();
    }

    await vi.waitFor(
      async () => {
        const { outcome } = await testScraps.sendScrap({
          authorId: ana,
          ownerId: bia,
          text: 'enviando…',
          sendKey,
        });
        expect(outcome?.$case).toBe('scrap');
      },
      { timeout: READ_WITHIN_MS, interval: 1_000 },
    );
    // The first try may still reach Kafka late: it is the same scrap.
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    const page = await newest(bia, bia);
    expect(page.scraps).toHaveLength(1);
    expect(page.total).toBe(1);
  });

  test('a scrap whose writing fell after Kafka is finished from the topic', async () => {
    const [ana, bia] = people(2);
    const scrapId = '0193c1f2-7a4e-7c21-9b1e-5f2a8d6c4e10';
    await testScraps.kafka.send('scraps', sentEvent(scrapId, bia, ana), scrapId);

    await vi.waitFor(
      async () => expect((await newest(bia, bia)).scraps.map(({ id }) => id)).toEqual([scrapId]),
      {
        timeout: READ_WITHIN_MS,
      },
    );
    expect((await testScraps.countScraps({ ownerId: bia, viewerId: bia })).total).toBe(1);
  });

  test('a late copy of the event does not bring back a deleted scrap', async () => {
    const [ana, bia] = people(2);
    const scrap = await sent(ana, bia, 'vai sumir');
    await testScraps.deleteScraps({ userId: bia, ownerId: bia, scrapIds: [scrap.id] });

    await testScraps.kafka.send('scraps', sentEvent(scrap.id, bia, ana), scrap.id);
    const marker = await sent(ana, bia, 'depois');

    await vi.waitFor(async () =>
      expect((await newest(bia, bia)).scraps.map(({ id }) => id)).toEqual([marker.id]),
    );
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    expect((await newest(bia, bia)).scraps.map(({ id }) => id)).toEqual([marker.id]);
    expect((await testScraps.countScraps({ ownerId: bia, viewerId: bia })).total).toBe(1);
  });
});

describe('answers and conversations', () => {
  test('the answer goes to the other page and the conversation shows both, in order', async () => {
    const [ana, bia] = people(2);
    const question = await sent(ana, bia, 'churras sábado?');
    const answer = await sent(bia, ana, 'vou sim!!', question.id);

    expect(answer.rootId).toBe(question.id);
    expect((await newest(ana, ana)).scraps.map(({ id }) => id)).toEqual([answer.id]);
    expect((await newest(bia, bia)).scraps[0]?.inConversation).toBe(true);

    const again = await sent(ana, bia, 'oba', answer.id);
    expect(again.rootId).toBe(question.id);

    const { scraps } = await testScraps.getConversation({ viewerId: ana, rootId: question.id });
    expect(scraps.map(({ id }) => id)).toEqual([question.id, answer.id, again.id]);
  });

  test('answering a scrap that is not on your own page starts a new conversation', async () => {
    const [ana, bia, caio] = people(3);
    const elsewhere = await sent(ana, caio, 'oi caio');
    const scrap = await sent(bia, ana, 'oi', elsewhere.id);
    expect(scrap.rootId).toBe(scrap.id);
  });
});

describe('scraps in a row', () => {
  test(`the ${SCRAPS_IN_A_ROW + 1}th in a row waits, and an answer ends the row`, async () => {
    const [ana, bia] = people(2);
    for (let index = 0; index < SCRAPS_IN_A_ROW; index += 1) await sent(ana, bia, `oi ${index}`);

    const { outcome } = await send(ana, bia, 'oi de novo');
    expect(outcome?.$case).toBe('waitSeconds');

    await sent(bia, ana, 'calma!');
    expect((await send(ana, bia, 'desculpa')).outcome?.$case).toBe('scrap');
  });

  test('a double click on a scrap that must wait does not slip through', async () => {
    const [ana, bia] = people(2);
    for (let index = 0; index < SCRAPS_IN_A_ROW; index += 1) await sent(ana, bia, `oi ${index}`);
    const sendKey = randomUUID();
    const clicks = await Promise.all(
      Array.from({ length: 5 }, () =>
        testScraps.sendScrap({ authorId: ana, ownerId: bia, text: 'mais um', sendKey }),
      ),
    );
    expect(clicks.map(({ outcome }) => outcome?.$case)).toEqual(Array(5).fill('waitSeconds'));
    expect((await newest(bia, bia)).total).toBe(SCRAPS_IN_A_ROW);
  });

  test('the limit holds when they are sent all at once', async () => {
    const [ana, bia] = people(2);
    const outcomes = await Promise.all(
      Array.from({ length: 10 }, (_, index) => send(ana, bia, `oi ${index}`)),
    );
    expect(outcomes.filter(({ outcome }) => outcome?.$case === 'scrap')).toHaveLength(
      SCRAPS_IN_A_ROW,
    );
  });
});

describe('ignoring', () => {
  test('the ignored author sees the scrap sent; nobody else sees it, and nothing is counted', async () => {
    const [ana, bia, caio] = people(3);
    testScraps.ignore(bia, ana);
    testScraps.announced();

    const scrap = await sent(ana, bia, 'oi?');

    expect((await newest(ana, bia)).scraps.map(({ id }) => id)).toEqual([scrap.id]);
    expect((await newest(bia, bia)).scraps).toEqual([]);
    expect((await newest(caio, bia)).scraps).toEqual([]);
    expect((await testScraps.countScraps({ ownerId: bia, viewerId: bia })).total).toBe(0);
    await vi.waitFor(() =>
      expect(testScraps.announced()).toEqual([
        expect.objectContaining({
          event: expect.objectContaining({ value: expect.objectContaining({ hidden: true }) }),
        }),
      ]),
    );
    await sent(caio, bia, 'para comparar');
    await vi.waitFor(async () => expect(await testScraps.liveNotices(bia)).toBe(1), READ_WITHIN_MS);
  });

  test('the ignored author sees their scraps counted, so the number does not give it away', async () => {
    const [ana, bia, caio] = people(3);
    testScraps.ignore(bia, ana);
    await sent(caio, bia, 'visível');
    const hidden = await sent(ana, bia, 'oi?');

    expect((await newest(ana, bia)).total).toBe(2);
    expect((await testScraps.countScraps({ ownerId: bia, viewerId: caio })).total).toBe(1);
    expect((await testScraps.countScraps({ ownerId: bia, viewerId: bia })).total).toBe(1);

    await testScraps.deleteScraps({ userId: ana, ownerId: bia, scrapIds: [hidden.id] });
    expect((await newest(ana, bia)).total).toBe(1);
  });
});

describe('live notices', () => {
  test("the owner's open pages are told of each scrap once it is stored, and of deletions", async () => {
    const [ana, bia] = people(2);
    const scrap = await sent(ana, bia, 'oi');
    await vi.waitFor(async () => expect(await testScraps.liveNotices(bia)).toBe(1), READ_WITHIN_MS);
    expect(await testScraps.liveNotices(ana)).toBe(0);

    await testScraps.deleteScraps({ userId: bia, ownerId: bia, scrapIds: [scrap.id] });
    expect(await testScraps.liveNotices(bia)).toBe(2);
  });
});

describe('the pages of a scrapbook', () => {
  test('ten at a time, newest first, with the leftovers on the last page', async () => {
    const [owner] = people(1);
    const writers = people(25);
    const ids: string[] = [];
    for (const writer of writers) ids.push((await sent(writer, owner, 'oi')).id);
    const newestFirst = ids.toReversed();
    const list = (page: Parameters<TestScraps['listScraps']>[0]['page']) =>
      testScraps.listScraps({ viewerId: owner, ownerId: owner, pageSize: 10, page });

    const first = await list({ $case: 'newest', value: true });
    expect(first.scraps.map(({ id }) => id)).toEqual(newestFirst.slice(0, 10));
    expect([first.hasNewer, first.hasOlder, first.total]).toEqual([false, true, 25]);

    const second = await list({ $case: 'olderThan', value: newestFirst[9] ?? '' });
    expect(second.scraps.map(({ id }) => id)).toEqual(newestFirst.slice(10, 20));

    const last = await list({ $case: 'oldest', value: true });
    expect(last.scraps.map(({ id }) => id)).toEqual(newestFirst.slice(20));
    expect([last.hasNewer, last.hasOlder]).toEqual([true, false]);

    const back = await list({ $case: 'newerThan', value: newestFirst[20] ?? '' });
    expect(back.scraps.map(({ id }) => id)).toEqual(newestFirst.slice(10, 20));
  });
});

describe('deleting', () => {
  test('the owner deletes any scrap, the author only theirs, nobody else any', async () => {
    const [ana, bia, caio] = people(3);
    const fromAna = await sent(ana, bia, 'da ana');
    const fromCaio = await sent(caio, bia, 'do caio');

    expect(
      (await testScraps.deleteScraps({ userId: caio, ownerId: bia, scrapIds: [fromAna.id] }))
        .deleted,
    ).toBe(0);
    expect(
      (
        await testScraps.deleteScraps({
          userId: ana,
          ownerId: bia,
          scrapIds: [fromAna.id, fromCaio.id],
        })
      ).deleted,
    ).toBe(1);
    const { deleted, total } = await testScraps.deleteScraps({
      userId: bia,
      ownerId: bia,
      scrapIds: [fromCaio.id],
    });
    expect([deleted, total]).toEqual([1, 0]);
  });

  test('the same scrap deleted twice at once is discounted once', async () => {
    const [ana, bia] = people(2);
    await sent(ana, bia, 'fica');
    const goes = await sent(testScraps.newPerson(), bia, 'vai');

    await Promise.all(
      Array.from({ length: 5 }, () =>
        testScraps.deleteScraps({ userId: bia, ownerId: bia, scrapIds: [goes.id] }),
      ),
    );
    expect((await testScraps.countScraps({ ownerId: bia, viewerId: bia })).total).toBe(1);
  });

  test(`more than 30 at once is refused`, async () => {
    const [bia] = people(1);
    const scrapIds = Array.from({ length: 31 }, () => '0193c1f2-7a4e-7c21-9b1e-5f2a8d6c4e10');
    await expect(
      testScraps.deleteScraps({ userId: bia, ownerId: bia, scrapIds }),
    ).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });
});

describe('counters', () => {
  test('the daily check puts wrong counters right', async () => {
    const [ana, bia, caio] = people(3);
    testScraps.ignore(bia, caio);
    await sent(ana, bia, 'um');
    await sent(ana, bia, 'dois');
    await sent(caio, bia, 'escondido');
    await testScraps.breakCounters(bia, caio);

    // The time of a change is Cassandra's: while its clock is ahead of ours, the page waits.
    await vi.waitFor(async () => {
      await testScraps.service.get(CounterCheck).checkAll(undefined, 0);
      expect((await testScraps.countScraps({ ownerId: bia, viewerId: bia })).total).toBe(2);
    }, 5_000);
    expect((await testScraps.countScraps({ ownerId: bia, viewerId: caio })).total).toBe(3);
  });

  test('a page that changed a moment ago is left for the next check', async () => {
    const [ana, bia] = people(2);
    await sent(ana, bia, 'um');
    await testScraps.breakCounters(bia, ana);

    await testScraps.service.get(CounterCheck).checkAll();
    expect((await testScraps.countScraps({ ownerId: bia, viewerId: bia })).total).toBe(6);
  });
});

describe('denunciar spam', () => {
  test("the scrap leaves the page for the owner's spam folder and goes to the staff with its text", async () => {
    const [ana, bia] = people(2);
    const spam = await sent(bia, ana, 'Compre já!');
    await sent(bia, ana, 'oi ana');
    testScraps.reports();

    await Promise.all([
      testScraps.reportSpam({ ownerId: ana, scrapIds: [spam.id] }),
      testScraps.reportSpam({ ownerId: ana, scrapIds: [spam.id] }),
    ]);

    // Asked once both ended: one may count while the other is still discounting.
    expect((await testScraps.countScraps({ ownerId: ana, viewerId: ana })).total).toBe(1);
    expect((await newest(ana, ana)).scraps.map(({ html }) => html)).toEqual(['oi ana']);
    expect((await testScraps.listSpam({ ownerId: ana })).scraps).toMatchObject([
      { id: spam.id, authorId: bia, html: 'Compre já!' },
    ]);
    const kind = ContentKind.CONTENT_KIND_SCRAP;
    await vi.waitFor(() => {
      const reports = testScraps.reports();
      // Twice at once may send twice: the same id, so the staff count it once.
      expect(new Set(reports.map(({ id }) => id))).toEqual(new Set([spam.id]));
      expect(reports[0]).toMatchObject({
        key: `${kind}:${spam.id}`,
        report: {
          content: { kind, id: spam.id, authorId: bia, placeId: ana },
          reporterId: ana,
          reason: Reason.REASON_SPAM,
          evidence: { text: 'Compre já!' },
        },
      });
    });
  });

  test('only on your own page, and never your own scraps', async () => {
    const [ana, bia] = people(2);
    const toBia = await sent(ana, bia, 'oi bia');
    const own = await sent(ana, ana, 'nota para mim');

    expect(
      (await testScraps.reportSpam({ ownerId: ana, scrapIds: [toBia.id, own.id] })).reported,
    ).toBe(0);
    expect((await newest(bia, bia)).scraps).toHaveLength(1);
  });

  test('while Kafka does not answer, nothing moves', async () => {
    const [ana, bia] = people(2);
    const spam = await sent(bia, ana, 'promoção');
    testScraps.kafka.pause();
    try {
      await expect(testScraps.reportSpam({ ownerId: ana, scrapIds: [spam.id] })).rejects.toThrow();
    } finally {
      testScraps.kafka.resume();
    }
    expect((await newest(ana, ana)).scraps.map(({ id }) => id)).toEqual([spam.id]);
  });

  test('the staff removing it, or the owner deleting it, empties the folder', async () => {
    const [ana, bia] = people(2);
    const first = await sent(bia, ana, 'um');
    const second = await sent(bia, ana, 'dois');
    await testScraps.reportSpam({ ownerId: ana, scrapIds: [first.id, second.id] });

    await testScraps.deleteSpam({ ownerId: ana, scrapIds: [first.id] });
    await testScraps.removedByStaff({
      kind: ContentKind.CONTENT_KIND_SCRAP,
      id: second.id,
      authorId: bia,
      placeId: ana,
    });

    await vi.waitFor(async () => {
      expect((await testScraps.listSpam({ ownerId: ana })).scraps).toEqual([]);
    }, READ_WITHIN_MS);
  });
});

describe('leaving Orkult', () => {
  test('takes the spam folder away, and what the person wrote in the folders of others', async () => {
    const [ana, bia, caio] = people(3);
    const fromBia = await sent(bia, ana, 'spam da bia');
    const fromCaio = await sent(caio, bia, 'spam do caio');
    await testScraps.reportSpam({ ownerId: ana, scrapIds: [fromBia.id] });
    await testScraps.reportSpam({ ownerId: bia, scrapIds: [fromCaio.id] });

    await testScraps.deleteAccount(bia);

    await vi.waitFor(async () => {
      expect((await testScraps.listSpam({ ownerId: ana })).scraps).toEqual([]);
      expect((await testScraps.listSpam({ ownerId: bia })).scraps).toEqual([]);
    }, READ_WITHIN_MS);
  });

  test('a scrap put in the folder while its author leaves goes too', async () => {
    const [ana, bia] = people(2);
    const scraps = await Promise.all([1, 2, 3].map((n) => sent(bia, ana, `spam ${n}`)));

    await Promise.all([
      testScraps.deleteAccount(bia),
      ...scraps.map(({ id }) => testScraps.reportSpam({ ownerId: ana, scrapIds: [id] })),
    ]);

    await vi.waitFor(async () => {
      expect((await testScraps.listSpam({ ownerId: ana })).scraps).toEqual([]);
    }, READ_WITHIN_MS);
  });

  test('the scrapbook goes, and so does everything the person wrote elsewhere', async () => {
    const [ana, bia, caio] = people(3);
    await sent(bia, ana, 'na página da ana');
    const kept = await sent(caio, bia, 'fica');
    const fromAna = await sent(ana, bia, 'da ana');
    await sent(bia, ana, 'resposta', undefined);

    await testScraps.deleteAccount(ana);

    await vi.waitFor(
      async () => {
        expect((await newest(bia, bia)).scraps.map(({ id }) => id)).toEqual([kept.id]);
        expect((await testScraps.countScraps({ ownerId: bia, viewerId: bia })).total).toBe(1);
        expect((await newest(bia, ana)).scraps).toEqual([]);
        expect((await testScraps.countScraps({ ownerId: ana, viewerId: ana })).total).toBe(0);
      },
      { timeout: READ_WITHIN_MS },
    );
    expect(
      (await testScraps.getConversation({ viewerId: bia, rootId: fromAna.id })).scraps,
    ).toEqual([]);
    expect(await denial(bia, ana, 'volta?')).toBe(SendDenial.SEND_DENIAL_NO_PROFILE);
  });
});

describe('privacy tab', () => {
  const everyone: Privacy = {
    writers: Reach.REACH_EVERYONE,
    readers: Reach.REACH_EVERYONE,
    testimonialReaders: Reach.REACH_EVERYONE,
  };

  test('open to everyone until the owner chooses, then only the circle chosen writes', async () => {
    const [ana, amiga, conhecida, estranha] = people(4);
    testScraps.befriend(ana, amiga);
    testScraps.introduce(ana, conhecida);
    expect((await testScraps.getPrivacy({ userId: ana })).privacy).toEqual(everyone);
    await sent(estranha, ana, 'qualquer um escreve');

    await testScraps.setPrivacy({
      userId: ana,
      privacy: { ...everyone, writers: Reach.REACH_FRIENDS_OF_FRIENDS },
    });
    expect(await denial(estranha, ana, 'agora não')).toBe(SendDenial.SEND_DENIAL_NOT_ALLOWED);
    await sent(conhecida, ana, 'amiga de amiga');
    await sent(amiga, ana, 'amiga');

    await testScraps.setPrivacy({
      userId: ana,
      privacy: { ...everyone, writers: Reach.REACH_FRIENDS },
    });
    expect(await denial(conhecida, ana, 'e agora?')).toBe(SendDenial.SEND_DENIAL_NOT_ALLOWED);
    await sent(amiga, ana, 'ainda pode');
    await sent(ana, ana, 'na própria página, sempre');
  });

  test('a closed scrapbook lists nothing to whoever is outside, says so, and keeps its count', async () => {
    const [ana, amiga, estranha] = people(3);
    testScraps.befriend(ana, amiga);
    const deAmiga = await sent(amiga, ana, 'só para amigos');
    const resposta = await sent(ana, amiga, 'resposta', deAmiga.id);
    await testScraps.setPrivacy({
      userId: ana,
      privacy: { ...everyone, readers: Reach.REACH_FRIENDS },
    });

    const outside = await newest(estranha, ana);
    expect(outside).toMatchObject({ scraps: [], closed: true, total: 1, mayWrite: true });
    expect((await newest(amiga, ana)).scraps.map(({ id }) => id)).toEqual([deAmiga.id]);
    expect((await newest(ana, ana)).closed).toBe(false);
    await testScraps.setPrivacy({
      userId: ana,
      privacy: { ...everyone, readers: Reach.REACH_FRIENDS, writers: Reach.REACH_FRIENDS },
    });
    expect(await newest(estranha, ana)).toMatchObject({ closed: true, mayWrite: false });
    expect(await newest(amiga, ana)).toMatchObject({ closed: false, mayWrite: true });
    // The conversation runs over both pages: outside, only the half on the open page shows.
    const shown = await testScraps.getConversation({ viewerId: estranha, rootId: deAmiga.id });
    expect(shown.scraps.map(({ id }) => id)).toEqual([resposta.id]);
  });

  test('closed testimonials list nothing to whoever is outside', async () => {
    const [ana, amiga, estranha] = people(3);
    testScraps.befriend(ana, amiga);
    await testScraps.setPrivacy({
      userId: ana,
      privacy: { ...everyone, testimonialReaders: Reach.REACH_FRIENDS },
    });
    expect(
      await testScraps.testimonials.listTestimonials({ ownerId: ana, viewerId: estranha, page: 1 }),
    ).toMatchObject({ accepted: [], closed: true });
    expect(await testScraps.testimonials.listTestimonials({ ownerId: ana, page: 1 })).toMatchObject(
      {
        closed: true,
      },
    );
    expect(
      await testScraps.testimonials.listTestimonials({ ownerId: ana, viewerId: amiga, page: 1 }),
    ).toMatchObject({ closed: false });
  });

  test('a choice outside the three is refused', async () => {
    const [ana] = people(1);
    await expect(
      testScraps.setPrivacy({
        userId: ana,
        privacy: { ...everyone, readers: Reach.REACH_UNSPECIFIED },
      }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test('leaving Orkult takes the choices away, and a page left open does not bring them back', async () => {
    const [ana] = people(1);
    await testScraps.setPrivacy({
      userId: ana,
      privacy: { ...everyone, writers: Reach.REACH_FRIENDS },
    });
    await testScraps.deleteAccount(ana);
    await vi.waitFor(
      async () => {
        const { rows } = await testScraps.database.query('SELECT FROM privacy WHERE user_id = $1', [
          ana,
        ]);
        expect(rows).toEqual([]);
      },
      { timeout: READ_WITHIN_MS },
    );
    await testScraps.setPrivacy({ userId: ana, privacy: everyone });
    const { rows } = await testScraps.database.query('SELECT FROM privacy WHERE user_id = $1', [
      ana,
    ]);
    expect(rows).toEqual([]);
  });
});

type People<Count extends number, Ids extends string[] = []> = Ids['length'] extends Count
  ? Ids
  : People<Count, [...Ids, string]>;

/** As many new people as asked, each one with a profile. */
function people<Count extends number>(count: Count): People<Count> {
  return Array.from({ length: count }, () => testScraps.newPerson()) as People<Count>;
}

function send(authorId: string, ownerId: string, text: string, replyTo?: string) {
  return testScraps.sendScrap({ authorId, ownerId, text, sendKey: randomUUID(), replyTo });
}

async function sent(
  authorId: string,
  ownerId: string,
  text: string,
  replyTo?: string,
): Promise<Scrap> {
  const { outcome } = await send(authorId, ownerId, text, replyTo);
  if (outcome?.$case !== 'scrap') throw new Error(`not sent: ${JSON.stringify(outcome)}`);
  return outcome.value;
}

async function denial(authorId: string, ownerId: string, text: string) {
  const { outcome } = await send(authorId, ownerId, text);
  return outcome?.$case === 'denial' ? outcome.value : undefined;
}

function newest(viewerId: string, ownerId: string) {
  return testScraps.listScraps({
    viewerId,
    ownerId,
    pageSize: 10,
    page: { $case: 'newest', value: true },
  });
}

function sentEvent(scrapId: string, ownerId: string, authorId: string): Uint8Array {
  return ScrapsEvent.encode({
    event: {
      $case: 'sent',
      value: {
        scrapId,
        ownerId,
        authorId,
        text: 'oi',
        rootId: scrapId,
        sentAt: 0,
        hidden: false,
        rich: false,
      },
    },
  }).finish();
}
