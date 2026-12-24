import { status } from '@grpc/grpc-js';
import { MAX_TESTIMONIAL_LENGTH, TESTIMONIALS_PER_PAGE } from '@orkult/contracts/scrap-rules';
import { type Testimonial, WriteTestimonialDenial } from '@orkult/contracts/testimonials';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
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

/** Two friends, new to the test. */
function friends(): [string, string] {
  const [a, b] = [testScraps.newPerson(), testScraps.newPerson()];
  testScraps.befriend(a, b);
  return [a, b];
}

async function written(authorId: string, ownerId: string, text: string): Promise<Testimonial> {
  const { outcome } = await testScraps.testimonials.writeTestimonial({ authorId, ownerId, text });
  if (outcome?.$case !== 'written') throw new Error(`not written: ${JSON.stringify(outcome)}`);
  return outcome.value;
}

const denial = (value: WriteTestimonialDenial) => ({ $case: 'denial', value });

test('many testimonials come in pages, and the totals count them all', async () => {
  const bia = testScraps.newPerson();
  const authors = Array.from({ length: TESTIMONIALS_PER_PAGE + 3 }, () => testScraps.newPerson());
  for (const author of authors) {
    testScraps.befriend(author, bia);
    const { id } = await written(author, bia, 'oi');
    await testScraps.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: id,
      accept: true,
    });
    // Another, left waiting.
    await written(author, bia, 'de novo');
  }
  const [first, second] = await Promise.all(
    [1, 2].map((page) =>
      testScraps.testimonials.listTestimonials({ ownerId: bia, viewerId: bia, page }),
    ),
  );
  expect(first).toMatchObject({ acceptedTotal: authors.length, waitingTotal: authors.length });
  expect(first?.waiting).toHaveLength(TESTIMONIALS_PER_PAGE);
  expect(
    [...(first?.accepted ?? []), ...(second?.accepted ?? [])].map(({ authorId }) => authorId),
  ).toEqual(authors.toReversed());
  // A visitor is not told how many wait.
  expect(await testScraps.testimonials.listTestimonials({ ownerId: bia, page: 1 })).toMatchObject({
    waiting: [],
    waitingTotal: 0,
  });
});

describe('writing a testimonial', () => {
  test('waits for the owner: only they see it, and they are told', async () => {
    const [ana, bia] = friends();
    await testScraps.announcedTestimonials();
    const testimonial = await written(ana, bia, '  [b]Amiga[/b] demais <i>!</i> [:)] ');
    expect(testimonial).toMatchObject({
      authorId: ana,
      ownerId: bia,
      accepted: false,
      html: '<b>Amiga</b> demais &lt;i&gt;!&lt;/i&gt; <img class="smiley" src="/img/smileys/smile.png" alt="[:)]" />',
    });

    expect(
      await testScraps.testimonials.listTestimonials({ ownerId: bia, viewerId: ana, page: 1 }),
    ).toEqual({
      accepted: [],
      waiting: [],
      closed: false,
      acceptedTotal: 0,
      waitingTotal: 0,
    });
    const own = await testScraps.testimonials.listTestimonials({
      ownerId: bia,
      viewerId: bia,
      page: 1,
    });
    expect(own.waiting.map(({ id }) => id)).toEqual([testimonial.id]);
    expect((await testScraps.testimonials.countWaiting({ ownerId: bia })).total).toBe(1);
    expect(await testScraps.announcedTestimonials()).toEqual([
      {
        key: bia,
        event: {
          $case: 'written',
          value: { testimonialId: testimonial.id, authorId: ana, ownerId: bia },
        },
      },
    ]);
    expect(await testScraps.liveNotices(bia)).toBeGreaterThan(0);
  });

  test('only between friends, and never about oneself', async () => {
    const [, bia] = friends();
    const stranger = testScraps.newPerson();
    const notFriends = denial(WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_NOT_FRIENDS);
    const write = (authorId: string, ownerId: string) =>
      testScraps.testimonials.writeTestimonial({ authorId, ownerId, text: 'oi' });

    expect((await write(stranger, bia)).outcome).toEqual(notFriends);
    expect((await write(bia, bia)).outcome).toEqual(notFriends);
  });

  test('a friend the owner ignores sees it waiting, and nobody else ever hears of it', async () => {
    const [ana, bia] = friends();
    testScraps.ignore(bia, ana);
    await testScraps.announcedTestimonials();
    const noticesBefore = await testScraps.liveNotices(bia);
    const { outcome } = await testScraps.testimonials.writeTestimonial({
      authorId: ana,
      ownerId: bia,
      text: 'oi',
    });
    expect(outcome?.$case).toBe('written');
    if (outcome?.$case !== 'written') return;

    const seen = await testScraps.testimonials.listTestimonials({
      ownerId: bia,
      viewerId: bia,
      page: 1,
    });
    expect(seen).toMatchObject({ accepted: [], waiting: [], waitingTotal: 0, closed: false });
    expect((await testScraps.testimonials.countWaiting({ ownerId: bia })).total).toBe(0);
    const { written } = await testScraps.testimonials.listWritten({ authorId: ana, page: 1 });
    expect(written.map(({ id, accepted }) => ({ id, accepted }))).toEqual([
      { id: outcome.value.id, accepted: false },
    ]);

    // Not even a forged answer brings it out.
    await testScraps.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: outcome.value.id,
      accept: true,
    });
    expect(
      (await testScraps.testimonials.listTestimonials({ ownerId: bia, page: 1 })).accepted,
    ).toEqual([]);
    expect(await testScraps.announcedTestimonials()).toEqual([]);
    expect(await testScraps.liveNotices(bia)).toBe(noticesBefore);
  });

  test(`up to ${MAX_TESTIMONIAL_LENGTH} characters, and not empty`, async () => {
    const [ana, bia] = friends();
    const write = (text: string) =>
      testScraps.testimonials.writeTestimonial({ authorId: ana, ownerId: bia, text });
    expect((await write('   ')).outcome).toEqual(
      denial(WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_EMPTY),
    );
    expect((await write('a'.repeat(MAX_TESTIMONIAL_LENGTH + 1))).outcome).toEqual(
      denial(WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_TOO_LONG),
    );
    expect((await write('a'.repeat(MAX_TESTIMONIAL_LENGTH))).outcome?.$case).toBe('written');
  });

  test('one waits at a time, however many are sent at once', async () => {
    const [ana, bia] = friends();
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        testScraps.testimonials.writeTestimonial({ authorId: ana, ownerId: bia, text: `${index}` }),
      ),
    );
    const cases = results.map(({ outcome }) => outcome?.$case);
    expect(cases.filter((each) => each === 'written')).toHaveLength(1);
    expect(results.filter(({ outcome }) => outcome?.$case === 'denial')).toHaveLength(9);
    expect(results.find(({ outcome }) => outcome?.$case === 'denial')?.outcome).toEqual(
      denial(WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_ALREADY_WAITING),
    );
  });
});

describe('answering', () => {
  test('accepted, it shows to everyone and takes the place of the older one by the same author', async () => {
    const [ana, bia] = friends();
    const first = await written(ana, bia, 'primeiro');
    await testScraps.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: first.id,
      accept: true,
    });
    const second = await written(ana, bia, 'segundo');
    await testScraps.announcedTestimonials();

    // Twice at once: one acceptance, one event.
    await Promise.all([
      testScraps.testimonials.answerTestimonial({
        ownerId: bia,
        testimonialId: second.id,
        accept: true,
      }),
      testScraps.testimonials.answerTestimonial({
        ownerId: bia,
        testimonialId: second.id,
        accept: true,
      }),
    ]);
    const seen = await testScraps.testimonials.listTestimonials({ ownerId: bia, page: 1 });
    expect(seen.accepted.map(({ id, accepted }) => ({ id, accepted }))).toEqual([
      { id: second.id, accepted: true },
    ]);
    expect(seen.waiting).toEqual([]);
    // The older one leaves the updates of friends with its place.
    expect((await testScraps.announcedTestimonials()).map(({ event }) => event)).toEqual([
      { $case: 'removed', value: { testimonialId: first.id, ownerId: bia } },
      { $case: 'accepted', value: { testimonialId: second.id, authorId: ana, ownerId: bia } },
    ]);
  });

  test('declined, it is gone; only the owner answers', async () => {
    const [ana, bia] = friends();
    const testimonial = await written(ana, bia, 'oi');
    await testScraps.testimonials.answerTestimonial({
      ownerId: ana,
      testimonialId: testimonial.id,
      accept: true,
    });
    expect((await testScraps.testimonials.countWaiting({ ownerId: bia })).total).toBe(1);

    await testScraps.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: testimonial.id,
      accept: false,
    });
    expect((await testScraps.testimonials.countWaiting({ ownerId: bia })).total).toBe(0);
    expect((await testScraps.testimonials.listWritten({ authorId: ana, page: 1 })).written).toEqual(
      [],
    );
  });

  test('a malformed id is refused', async () => {
    const [, bia] = friends();
    await expect(
      testScraps.testimonials.answerTestimonial({ ownerId: bia, testimonialId: 'x', accept: true }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});

describe('removing', () => {
  test('the author and the owner may; nobody else', async () => {
    const [ana, bia] = friends();
    const other = testScraps.newPerson();
    const byAna = await written(ana, bia, 'de Ana');
    await testScraps.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: byAna.id,
      accept: true,
    });

    await testScraps.testimonials.removeTestimonial({ userId: other, testimonialId: byAna.id });
    expect(
      (await testScraps.testimonials.listTestimonials({ ownerId: bia, page: 1 })).accepted,
    ).toHaveLength(1);
    expect(
      (await testScraps.testimonials.listWritten({ authorId: ana, page: 1 })).written,
    ).toHaveLength(1);

    await testScraps.announcedTestimonials();
    await testScraps.testimonials.removeTestimonial({ userId: ana, testimonialId: byAna.id });
    expect(
      (await testScraps.testimonials.listTestimonials({ ownerId: bia, page: 1 })).accepted,
    ).toEqual([]);

    const again = await written(ana, bia, 'de novo');
    await testScraps.testimonials.removeTestimonial({ userId: bia, testimonialId: again.id });
    expect((await testScraps.testimonials.listWritten({ authorId: ana, page: 1 })).written).toEqual(
      [],
    );
    // Only the accepted one was ever an update.
    expect((await testScraps.announcedTestimonials()).map(({ event }) => event)).toEqual([
      { $case: 'removed', value: { testimonialId: byAna.id, ownerId: bia } },
      { $case: 'written', value: { testimonialId: again.id, authorId: ana, ownerId: bia } },
    ]);
  });
});

describe('leaving Orkult', () => {
  test('takes what the person wrote and what was written about them, even one sent meanwhile', async () => {
    const [ana, bia] = friends();
    const carla = testScraps.newPerson();
    testScraps.befriend(carla, ana);
    const aboutAna = await written(bia, ana, 'sobre Ana');
    await testScraps.testimonials.answerTestimonial({
      ownerId: ana,
      testimonialId: aboutAna.id,
      accept: true,
    });

    await Promise.all([
      testScraps.deleteAccount(ana),
      ...Array.from({ length: 5 }, () =>
        testScraps.testimonials
          .writeTestimonial({ authorId: ana, ownerId: carla, text: 'oi' })
          .catch(() => undefined),
      ),
    ]);
    await vi.waitFor(
      async () => {
        const { rows } = await testScraps.database.query(
          'SELECT FROM testimonials WHERE author_id = $1 OR owner_id = $1',
          [ana],
        );
        expect(rows).toEqual([]);
        expect(
          (await testScraps.database.query('SELECT FROM erased_users WHERE user_id = $1', [ana]))
            .rowCount,
        ).toBe(1);
      },
      { timeout: READ_WITHIN_MS, interval: 500 },
    );
    const late = await testScraps.testimonials.writeTestimonial({
      authorId: ana,
      ownerId: carla,
      text: 'oi',
    });
    expect(late.outcome).toEqual(
      denial(WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_NOT_FRIENDS),
    );
  });
});
