import { status } from '@grpc/grpc-js';
import { MAX_TESTIMONIAL_LENGTH } from '@orkult/contracts/scrap-rules';
import { type Testimonial, WriteTestimonialDenial } from '@orkult/contracts/testimonials';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { type Recados, startRecados } from './support/recados.js';

/** The first event waits for Kafka to hand the topics to the service. */
const READ_WITHIN_MS = 30_000;

let recados: Recados;

beforeAll(async () => {
  recados = await startRecados();
}, 240_000);

afterAll(async () => {
  await recados?.stop();
});

/** Two friends, new to the test. */
function friends(): [string, string] {
  const [a, b] = [recados.newPerson(), recados.newPerson()];
  recados.befriend(a, b);
  return [a, b];
}

async function written(authorId: string, ownerId: string, text: string): Promise<Testimonial> {
  const { outcome } = await recados.testimonials.writeTestimonial({ authorId, ownerId, text });
  if (outcome?.$case !== 'written') throw new Error(`not written: ${JSON.stringify(outcome)}`);
  return outcome.value;
}

const denial = (value: WriteTestimonialDenial) => ({ $case: 'denial', value });

describe('writing a testimonial', () => {
  test('waits for the owner: only they see it, and they are told', async () => {
    const [ana, bia] = friends();
    await recados.announcedTestimonials();
    const testimonial = await written(ana, bia, '  [b]Amiga[/b] demais <i>!</i> [:)] ');
    expect(testimonial).toMatchObject({
      authorId: ana,
      ownerId: bia,
      accepted: false,
      html: '<b>Amiga</b> demais &lt;i&gt;!&lt;/i&gt; <img class="smiley" src="/img/smileys/smile.png" alt="[:)]" />',
    });

    expect(await recados.testimonials.listTestimonials({ ownerId: bia, viewerId: ana })).toEqual({
      accepted: [],
      waiting: [],
      closed: false,
    });
    const own = await recados.testimonials.listTestimonials({ ownerId: bia, viewerId: bia });
    expect(own.waiting.map(({ id }) => id)).toEqual([testimonial.id]);
    expect((await recados.testimonials.countWaiting({ ownerId: bia })).total).toBe(1);
    expect(await recados.announcedTestimonials()).toEqual([
      {
        key: bia,
        event: {
          $case: 'written',
          value: { testimonialId: testimonial.id, authorId: ana, ownerId: bia },
        },
      },
    ]);
    expect(await recados.liveNotices(bia)).toBeGreaterThan(0);
  });

  test('only between friends, and never about oneself', async () => {
    const [, bia] = friends();
    const stranger = recados.newPerson();
    const notFriends = denial(WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_NOT_FRIENDS);
    const write = (authorId: string, ownerId: string) =>
      recados.testimonials.writeTestimonial({ authorId, ownerId, text: 'oi' });

    expect((await write(stranger, bia)).outcome).toEqual(notFriends);
    expect((await write(bia, bia)).outcome).toEqual(notFriends);
  });

  test('a friend the owner ignores sees it waiting, and nobody else ever hears of it', async () => {
    const [ana, bia] = friends();
    recados.ignore(bia, ana);
    await recados.announcedTestimonials();
    const noticesBefore = await recados.liveNotices(bia);
    const { outcome } = await recados.testimonials.writeTestimonial({
      authorId: ana,
      ownerId: bia,
      text: 'oi',
    });
    expect(outcome?.$case).toBe('written');
    if (outcome?.$case !== 'written') return;

    const seen = await recados.testimonials.listTestimonials({ ownerId: bia, viewerId: bia });
    expect(seen).toEqual({ accepted: [], waiting: [], closed: false });
    expect((await recados.testimonials.countWaiting({ ownerId: bia })).total).toBe(0);
    const { written } = await recados.testimonials.listWritten({ authorId: ana });
    expect(written.map(({ id, accepted }) => ({ id, accepted }))).toEqual([
      { id: outcome.value.id, accepted: false },
    ]);

    // Not even a forged answer brings it out.
    await recados.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: outcome.value.id,
      accept: true,
    });
    expect((await recados.testimonials.listTestimonials({ ownerId: bia })).accepted).toEqual([]);
    expect(await recados.announcedTestimonials()).toEqual([]);
    expect(await recados.liveNotices(bia)).toBe(noticesBefore);
  });

  test(`up to ${MAX_TESTIMONIAL_LENGTH} characters, and not empty`, async () => {
    const [ana, bia] = friends();
    const write = (text: string) =>
      recados.testimonials.writeTestimonial({ authorId: ana, ownerId: bia, text });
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
        recados.testimonials.writeTestimonial({ authorId: ana, ownerId: bia, text: `${index}` }),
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
    await recados.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: first.id,
      accept: true,
    });
    const second = await written(ana, bia, 'segundo');
    await recados.announcedTestimonials();

    // Twice at once: one acceptance, one event.
    await Promise.all([
      recados.testimonials.answerTestimonial({
        ownerId: bia,
        testimonialId: second.id,
        accept: true,
      }),
      recados.testimonials.answerTestimonial({
        ownerId: bia,
        testimonialId: second.id,
        accept: true,
      }),
    ]);
    const seen = await recados.testimonials.listTestimonials({ ownerId: bia });
    expect(seen.accepted.map(({ id, accepted }) => ({ id, accepted }))).toEqual([
      { id: second.id, accepted: true },
    ]);
    expect(seen.waiting).toEqual([]);
    // The older one leaves the updates of friends with its place.
    expect((await recados.announcedTestimonials()).map(({ event }) => event)).toEqual([
      { $case: 'removed', value: { testimonialId: first.id, ownerId: bia } },
      { $case: 'accepted', value: { testimonialId: second.id, authorId: ana, ownerId: bia } },
    ]);
  });

  test('declined, it is gone; only the owner answers', async () => {
    const [ana, bia] = friends();
    const testimonial = await written(ana, bia, 'oi');
    await recados.testimonials.answerTestimonial({
      ownerId: ana,
      testimonialId: testimonial.id,
      accept: true,
    });
    expect((await recados.testimonials.countWaiting({ ownerId: bia })).total).toBe(1);

    await recados.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: testimonial.id,
      accept: false,
    });
    expect((await recados.testimonials.countWaiting({ ownerId: bia })).total).toBe(0);
    expect((await recados.testimonials.listWritten({ authorId: ana })).written).toEqual([]);
  });

  test('a malformed id is refused', async () => {
    const [, bia] = friends();
    await expect(
      recados.testimonials.answerTestimonial({ ownerId: bia, testimonialId: 'x', accept: true }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});

describe('removing', () => {
  test('the author and the owner may; nobody else', async () => {
    const [ana, bia] = friends();
    const other = recados.newPerson();
    const byAna = await written(ana, bia, 'de Ana');
    await recados.testimonials.answerTestimonial({
      ownerId: bia,
      testimonialId: byAna.id,
      accept: true,
    });

    await recados.testimonials.removeTestimonial({ userId: other, testimonialId: byAna.id });
    expect((await recados.testimonials.listTestimonials({ ownerId: bia })).accepted).toHaveLength(
      1,
    );
    expect((await recados.testimonials.listWritten({ authorId: ana })).written).toHaveLength(1);

    await recados.announcedTestimonials();
    await recados.testimonials.removeTestimonial({ userId: ana, testimonialId: byAna.id });
    expect((await recados.testimonials.listTestimonials({ ownerId: bia })).accepted).toEqual([]);

    const again = await written(ana, bia, 'de novo');
    await recados.testimonials.removeTestimonial({ userId: bia, testimonialId: again.id });
    expect((await recados.testimonials.listWritten({ authorId: ana })).written).toEqual([]);
    // Only the accepted one was ever an update.
    expect((await recados.announcedTestimonials()).map(({ event }) => event)).toEqual([
      { $case: 'removed', value: { testimonialId: byAna.id, ownerId: bia } },
      { $case: 'written', value: { testimonialId: again.id, authorId: ana, ownerId: bia } },
    ]);
  });
});

describe('leaving Orkult', () => {
  test('takes what the person wrote and what was written about them, even one sent meanwhile', async () => {
    const [ana, bia] = friends();
    const carla = recados.newPerson();
    recados.befriend(carla, ana);
    const aboutAna = await written(bia, ana, 'sobre Ana');
    await recados.testimonials.answerTestimonial({
      ownerId: ana,
      testimonialId: aboutAna.id,
      accept: true,
    });

    await Promise.all([
      recados.deleteAccount(ana),
      ...Array.from({ length: 5 }, () =>
        recados.testimonials
          .writeTestimonial({ authorId: ana, ownerId: carla, text: 'oi' })
          .catch(() => undefined),
      ),
    ]);
    await vi.waitFor(
      async () => {
        const { rows } = await recados.database.query(
          'SELECT FROM testimonials WHERE author_id = $1 OR owner_id = $1',
          [ana],
        );
        expect(rows).toEqual([]);
        expect(
          (await recados.database.query('SELECT FROM erased_users WHERE user_id = $1', [ana]))
            .rowCount,
        ).toBe(1);
      },
      { timeout: READ_WITHIN_MS, interval: 500 },
    );
    const late = await recados.testimonials.writeTestimonial({
      authorId: ana,
      ownerId: carla,
      text: 'oi',
    });
    expect(late.outcome).toEqual(
      denial(WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_NOT_FRIENDS),
    );
  });
});
