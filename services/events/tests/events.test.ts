import { status } from '@grpc/grpc-js';
import { EVENT_CHANGES_PER_DAY, EVENTS_PER_DAY } from '@orkult/contracts/event-rules';
import { DraftDenial, GuestAnswer, News, Privacy } from '@orkult/contracts/events';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { dayFromToday, draft, startEvents, type TestEvents } from './support/events.js';

const { GUEST_ANSWER_YES: YES, GUEST_ANSWER_MAYBE: MAYBE, GUEST_ANSWER_NO: NO } = GuestAnswer;
const NONE = GuestAnswer.GUEST_ANSWER_NONE;

let testEvents: TestEvents;

beforeAll(async () => {
  testEvents = await startEvents();
}, 180_000);

afterAll(async () => {
  await testEvents?.stop();
});

/** An owner with these friends, each a new person. */
function ownerWith(friendCount: number): [string, ...string[]] {
  const owner = testEvents.newPerson();
  const friends = Array.from({ length: friendCount }, () => {
    const friend = testEvents.newPerson();
    testEvents.befriend(owner, friend);
    return friend;
  });
  return [owner, ...friends];
}

async function rejection(call: Promise<unknown>) {
  return call.then(
    () => undefined,
    (error: { code: number }) => error.code,
  );
}

describe('making an event', () => {
  it('keeps it, with the owner going and only close friends invited', async () => {
    const [ana, bia, caio] = ownerWith(2);
    const stranger = testEvents.newPerson();
    testEvents.ignore(caio as string, ana);
    await testEvents.announced();

    const eventId = await testEvents.made(ana, {}, [bia as string, caio as string, stranger, ana]);
    const { event } = await testEvents.getEvent({ viewerId: ana, eventId });

    expect(event).toMatchObject({
      title: 'Churrasco de fim de ano',
      privacy: Privacy.PRIVACY_OPEN,
      time: '13:00',
      cancelled: false,
      past: false,
      guests: [
        { userId: ana, answer: YES },
        { userId: bia, answer: NONE },
      ],
    });
    expect(event?.detailsHtml).toContain('<b>carne</b>');
    expect(event?.detailsHtml).toContain('class="smiley"');
    expect(await testEvents.announced()).toEqual([
      {
        key: `event:${eventId}`,
        announcement: {
          $case: 'invited',
          value: expect.objectContaining({ guestIds: [bia] }),
        },
      },
    ]);
  });

  it('never keeps HTML typed in the details', async () => {
    const [ana] = ownerWith(0);
    const eventId = await testEvents.made(ana, { details: '<script>alert(1)</script><b>oi</b>' });
    const { event } = await testEvents.getEvent({ viewerId: ana, eventId });
    expect(event?.detailsHtml).not.toContain('<script');
    expect(event?.detailsHtml).toContain('&lt;b&gt;oi&lt;/b&gt;');
  });

  it('says why a draft is not kept', async () => {
    const [ana] = ownerWith(0);
    const denial = async (changes: Parameters<typeof draft>[0]) => {
      const { outcome } = await testEvents.createEvent({
        ownerId: ana,
        draft: draft(changes),
        guestIds: [],
      });
      return outcome?.$case === 'denial' ? outcome.value : undefined;
    };
    expect(await denial({ title: '   ' })).toBe(DraftDenial.DRAFT_DENIAL_NO_TITLE);
    expect(await denial({ title: 'x'.repeat(101) })).toBe(DraftDenial.DRAFT_DENIAL_TOO_LONG);
    expect(await denial({ date: dayFromToday(-1) })).toBe(DraftDenial.DRAFT_DENIAL_PAST);
    expect(await denial({ date: '2027-02-30' })).toBe(DraftDenial.DRAFT_DENIAL_BAD_DATE);
    expect(await denial({ date: dayFromToday(3 * 366) })).toBe(DraftDenial.DRAFT_DENIAL_BAD_DATE);
    // Today is still to come, where the event happens.
    expect(await denial({ date: dayFromToday(0) })).toBeUndefined();
    expect(
      await rejection(
        testEvents.createEvent({
          ownerId: ana,
          draft: draft({ timeZone: 'Mars/Olympus' }),
          guestIds: [],
        }),
      ),
    ).toBe(status.INVALID_ARGUMENT);
    expect(
      await rejection(
        testEvents.createEvent({ ownerId: ana, draft: draft({ time: '25:00' }), guestIds: [] }),
      ),
    ).toBe(status.INVALID_ARGUMENT);
  });

  it('makes no more than the limit of a day, even all at once', async () => {
    const [ana] = ownerWith(0);
    const outcomes = await Promise.all(
      Array.from({ length: EVENTS_PER_DAY + 5 }, () =>
        testEvents.createEvent({ ownerId: ana, draft: draft(), guestIds: [] }),
      ),
    );
    const made = outcomes.filter(({ outcome }) => outcome?.$case === 'eventId');
    expect(made).toHaveLength(EVENTS_PER_DAY);
  });

  it('asks Amigos again: without it, nobody is invited', async () => {
    const [ana, bia] = ownerWith(1);
    testEvents.amigosDown(true);
    try {
      const code = await rejection(
        testEvents.createEvent({ ownerId: ana, draft: draft(), guestIds: [bia as string] }),
      );
      expect(code).toBe(status.UNAVAILABLE);
    } finally {
      testEvents.amigosDown(false);
    }
  });
});

describe('who sees an event', () => {
  it('hides a private event from whoever is not invited, the same as no event', async () => {
    const [ana, bia] = ownerWith(1);
    const caio = testEvents.newPerson();
    const eventId = await testEvents.made(
      ana,
      { privacy: Privacy.PRIVACY_PRIVATE, title: 'Festa surpresa' },
      [bia as string],
    );

    const unseen = await testEvents.getEvent({ viewerId: caio, eventId });
    const nothing = await testEvents.getEvent({ viewerId: caio, eventId: crypto.randomUUID() });
    expect(unseen).toEqual(nothing);
    expect(unseen.event).toBeUndefined();
    expect((await testEvents.getEvent({ viewerId: bia as string, eventId })).event?.title).toBe(
      'Festa surpresa',
    );
    expect(await testEvents.eventAccess({ userId: caio, eventId })).toMatchObject({ sees: false });
    expect(
      await testEvents.listWeek({ viewerId: caio, personId: ana, from: dayFromToday(5) }),
    ).toEqual({ events: [] });
  });

  it('lets anyone see a public event, but only the invited come', async () => {
    const [ana] = ownerWith(0);
    const duda = testEvents.newPerson();
    const eventId = await testEvents.made(ana, { privacy: Privacy.PRIVACY_PUBLIC });
    const seen = await testEvents.getEvent({ viewerId: duda, eventId });
    expect(seen.event?.privacy).toBe(Privacy.PRIVACY_PUBLIC);
    expect(seen.mayJoin).toBe(false);
    expect(await testEvents.join({ userId: duda, eventId })).toEqual({ joined: false });
  });
});

describe('answering', () => {
  it('takes yes, maybe and no, and tells only real changes', async () => {
    const [ana, bia] = ownerWith(1);
    const eventId = await testEvents.made(ana, {}, [bia as string]);
    await testEvents.announced();

    expect(await testEvents.answer({ userId: bia as string, eventId, answer: MAYBE })).toEqual({
      answered: true,
    });
    await testEvents.answer({ userId: bia as string, eventId, answer: YES });
    await testEvents.answer({ userId: bia as string, eventId, answer: YES });

    const told = (await testEvents.announced()).map(({ announcement }) => announcement);
    expect(told).toEqual([
      { $case: 'answered', value: expect.objectContaining({ userId: bia, answer: MAYBE }) },
      { $case: 'answered', value: expect.objectContaining({ userId: bia, answer: YES }) },
    ]);
    const { answer, mayAnswer, mayAddPhotos } = await testEvents.getEvent({
      viewerId: bia as string,
      eventId,
    });
    expect({ answer, mayAnswer, mayAddPhotos }).toEqual({
      answer: YES,
      mayAnswer: true,
      mayAddPhotos: true,
    });
  });

  it('refuses whoever is not invited, the owner and "none"', async () => {
    const [ana, bia] = ownerWith(1);
    const eventId = await testEvents.made(ana, { privacy: Privacy.PRIVACY_PUBLIC });
    expect(await testEvents.answer({ userId: bia as string, eventId, answer: YES })).toEqual({
      answered: false,
    });
    expect(await testEvents.answer({ userId: ana, eventId, answer: NO })).toEqual({
      answered: false,
    });
    expect(
      await rejection(testEvents.answer({ userId: bia as string, eventId, answer: NONE })),
    ).toBe(status.INVALID_ARGUMENT);
  });

  it('closes answers once the event is past, but keeps its photos open', async () => {
    const [ana, bia] = ownerWith(1);
    const eventId = await testEvents.made(ana, {}, [bia as string]);
    await testEvents.answer({ userId: bia as string, eventId, answer: YES });
    await testEvents.pass(eventId);

    expect(await testEvents.answer({ userId: bia as string, eventId, answer: NO })).toEqual({
      answered: false,
    });
    const seen = await testEvents.getEvent({ viewerId: bia as string, eventId });
    expect(seen.event?.past).toBe(true);
    expect(seen.mayAnswer).toBe(false);
    expect(seen.mayAddPhotos).toBe(true);
    expect(await testEvents.eventAccess({ userId: bia as string, eventId })).toMatchObject({
      sees: true,
      adds: true,
    });
  });
});

describe('joining an open event', () => {
  it('takes whoever asks as going, once', async () => {
    const [ana] = ownerWith(0);
    const duda = testEvents.newPerson();
    const eventId = await testEvents.made(ana);
    await testEvents.announced();

    expect((await testEvents.getEvent({ viewerId: duda, eventId })).mayJoin).toBe(true);
    const joins = await Promise.all(
      [1, 2, 3].map(() => testEvents.join({ userId: duda, eventId })),
    );
    expect(joins.filter(({ joined }) => joined)).toHaveLength(1);

    const { event, answer } = await testEvents.getEvent({ viewerId: duda, eventId });
    expect(answer).toBe(YES);
    expect(event?.guests).toContainEqual({ userId: duda, answer: YES });
    expect(await testEvents.announced()).toEqual([
      expect.objectContaining({
        announcement: {
          $case: 'answered',
          value: expect.objectContaining({ userId: duda, answer: YES }),
        },
      }),
    ]);
  });

  it('does not take someone the owner ignores', async () => {
    const [ana] = ownerWith(0);
    const edu = testEvents.newPerson();
    testEvents.ignore(ana, edu);
    const eventId = await testEvents.made(ana);
    expect((await testEvents.getEvent({ viewerId: edu, eventId })).mayJoin).toBe(false);
    expect(await testEvents.join({ userId: edu, eventId })).toEqual({ joined: false });
  });

  it('shows the event without the button while Amigos is away', async () => {
    const [ana] = ownerWith(0);
    const duda = testEvents.newPerson();
    const eventId = await testEvents.made(ana);
    testEvents.amigosDown(true);
    try {
      const seen = await testEvents.getEvent({ viewerId: duda, eventId });
      expect(seen.event?.title).toBe('Churrasco de fim de ano');
      expect(seen.mayJoin).toBe(false);
    } finally {
      testEvents.amigosDown(false);
    }
  });
});

describe('inviting', () => {
  it('is for the owner only, and never invites twice', async () => {
    const [ana, bia, caio] = ownerWith(2);
    const eventId = await testEvents.made(ana, {}, [bia as string]);
    await testEvents.answer({ userId: bia as string, eventId, answer: NO });

    expect(
      await testEvents.inviteGuests({ ownerId: bia as string, eventId, userIds: [caio as string] }),
    ).toMatchObject({ refused: true, invitedIds: [] });

    const invites = await Promise.all(
      [1, 2, 3, 4].map(() =>
        testEvents.inviteGuests({
          ownerId: ana,
          eventId,
          userIds: [bia as string, caio as string],
        }),
      ),
    );
    expect(invites.flatMap(({ invitedIds }) => invitedIds)).toEqual([caio]);
    const { event } = await testEvents.getEvent({ viewerId: ana, eventId });
    // Saying no stays no.
    expect(event?.guests).toContainEqual({ userId: bia, answer: NO });
  });
});

describe('changing and cancelling', () => {
  it('tells a change to those not saying no, and nothing for no change', async () => {
    const [ana, bia, caio, duda] = ownerWith(3);
    const eventId = await testEvents.made(ana, {}, [bia as string, caio as string, duda as string]);
    await testEvents.answer({ userId: bia as string, eventId, answer: YES });
    await testEvents.answer({ userId: caio as string, eventId, answer: NO });
    await testEvents.announced();

    expect(await testEvents.editEvent({ ownerId: ana, eventId, draft: draft() })).toEqual({
      refused: false,
    });
    expect(await testEvents.announced()).toEqual([]);

    await testEvents.editEvent({ ownerId: ana, eventId, draft: draft({ time: '14:00' }) });
    expect(await testEvents.announced()).toEqual([
      expect.objectContaining({
        announcement: {
          $case: 'changed',
          value: expect.objectContaining({ guestIds: [bia, duda], goingIds: [bia] }),
        },
      }),
    ]);
    expect(await testEvents.editEvent({ ownerId: bia as string, eventId, draft: draft() })).toEqual(
      {
        refused: true,
      },
    );
  });

  it('cancels without deleting, and tells those not saying no', async () => {
    const [ana, bia, caio] = ownerWith(2);
    const eventId = await testEvents.made(ana, {}, [bia as string, caio as string]);
    await testEvents.answer({ userId: caio as string, eventId, answer: NO });
    await testEvents.announced();

    expect(await testEvents.cancelEvent({ ownerId: bia as string, eventId })).toEqual({
      cancelled: false,
    });
    const cancels = await Promise.all(
      [1, 2, 3].map(() => testEvents.cancelEvent({ ownerId: ana, eventId })),
    );
    expect(cancels.filter(({ cancelled }) => cancelled)).toHaveLength(1);
    expect(await testEvents.announced()).toEqual([
      expect.objectContaining({
        announcement: {
          $case: 'cancelled',
          value: expect.objectContaining({ guestIds: [bia], goingIds: [] }),
        },
      }),
    ]);

    const seen = await testEvents.getEvent({ viewerId: bia as string, eventId });
    expect(seen.event?.cancelled).toBe(true);
    expect(seen.mayAnswer).toBe(false);
    expect(await testEvents.answer({ userId: bia as string, eventId, answer: YES })).toEqual({
      answered: false,
    });
    expect(await testEvents.editEvent({ ownerId: ana, eventId, draft: draft() })).toEqual({
      refused: true,
    });
  });

  it('never lets an answer in after a cancellation, even at the same time', async () => {
    const [ana, ...friends] = ownerWith(10);
    const eventId = await testEvents.made(ana, {}, friends);
    await testEvents.announced();
    await Promise.all([
      ...friends.map((userId) => testEvents.answer({ userId, eventId, answer: YES })),
      testEvents.cancelEvent({ ownerId: ana, eventId }),
    ]);
    const told = (await testEvents.announced()).map(({ announcement }) => announcement?.$case);
    // Every answer told came before the cancellation, which was told last.
    expect(told.at(-1)).toBe('cancelled');
    const { rows } = await testEvents.database.query(
      `SELECT count(*)::int AS count FROM guests g JOIN events e ON e.id = g.event_id
       WHERE g.event_id = $1 AND g.answered_at > e.cancelled_at`,
      [eventId],
    );
    expect(rows[0].count).toBe(0);
  });
});

describe('the box of the home', () => {
  it('shows invitations, answers, changes and cancellations until the event is opened', async () => {
    const [ana, bia, caio] = ownerWith(2);
    const party = await testEvents.made(ana, { title: 'Festa', date: dayFromToday(2) }, [
      bia as string,
      caio as string,
    ]);
    const lunch = await testEvents.made(ana, { title: 'Almoço', date: dayFromToday(3) }, [
      bia as string,
    ]);

    const newsOf = async (userId: string) =>
      (await testEvents.eventsBox({ userId })).news.map(({ title, news, answers }) => ({
        title,
        news,
        answers,
      }));
    expect(await newsOf(bia as string)).toEqual([
      { title: 'Festa', news: News.NEWS_INVITED, answers: 0 },
      { title: 'Almoço', news: News.NEWS_INVITED, answers: 0 },
    ]);

    await testEvents.answer({ userId: bia as string, eventId: party, answer: YES });
    await testEvents.answer({ userId: caio as string, eventId: party, answer: MAYBE });
    expect(await newsOf(ana)).toEqual([{ title: 'Festa', news: News.NEWS_ANSWERS, answers: 2 }]);
    // Its album or its edit page read it without opening it.
    await testEvents.getEvent({ viewerId: ana, eventId: party });
    expect(await newsOf(ana)).toHaveLength(1);
    await testEvents.getEvent({ viewerId: ana, eventId: party, opened: true });
    expect(await newsOf(ana)).toEqual([]);

    await testEvents.editEvent({
      ownerId: ana,
      eventId: party,
      draft: draft({ title: 'Festa', date: dayFromToday(2), address: 'Rua Nova' }),
    });
    await testEvents.cancelEvent({ ownerId: ana, eventId: lunch });
    expect(await newsOf(bia as string)).toEqual([
      { title: 'Festa', news: News.NEWS_CHANGED, answers: 0 },
      { title: 'Almoço', news: News.NEWS_CANCELLED, answers: 0 },
    ]);
    await testEvents.getEvent({ viewerId: bia as string, eventId: party, opened: true });
    await testEvents.getEvent({ viewerId: bia as string, eventId: lunch, opened: true });
    expect(await newsOf(bia as string)).toEqual([]);
  });
});

describe('the week', () => {
  it('lists what one owns and goes or might go to, by day, as the viewer may see', async () => {
    const [ana, bia] = ownerWith(1);
    const stranger = testEvents.newPerson();
    await testEvents.made(bia as string, { title: 'Dela', date: dayFromToday(10), time: '' });
    const going = await testEvents.made(ana, { title: 'Vou', date: dayFromToday(11) }, [
      bia as string,
    ]);
    const secret = await testEvents.made(
      ana,
      { title: 'Segredo', date: dayFromToday(12), privacy: Privacy.PRIVACY_PRIVATE },
      [bia as string],
    );
    await testEvents.made(ana, { title: 'Longe', date: dayFromToday(20) }, [bia as string]);
    await testEvents.answer({ userId: bia as string, eventId: going, answer: YES });
    await testEvents.answer({ userId: bia as string, eventId: secret, answer: MAYBE });

    const titles = async (viewerId: string) =>
      (
        await testEvents.listWeek({ viewerId, personId: bia as string, from: dayFromToday(10) })
      ).events.map(({ title }) => title);
    expect(await titles(bia as string)).toEqual(['Dela', 'Vou', 'Segredo']);
    expect(await titles(stranger)).toEqual(['Dela', 'Vou']);
  });
});

describe('the map', () => {
  it('looks an address up once, with our own User-Agent, and shares what it found', async () => {
    const [ana] = ownerWith(0);
    testEvents.places.set('Av. Paulista, 1578, São Paulo', { lat: -23.5614, lon: -46.6559 });
    const first = await testEvents.made(ana, { address: 'Av. Paulista, 1578, São Paulo' });

    await vi.waitFor(async () => {
      const { event } = await testEvents.getEvent({ viewerId: ana, eventId: first });
      expect(event?.place).toEqual({ latitude: -23.5614, longitude: -46.6559 });
    }, 15_000);
    const second = await testEvents.made(ana, { address: '  av. paulista,   1578, são paulo ' });
    await vi.waitFor(async () => {
      const { event } = await testEvents.getEvent({ viewerId: ana, eventId: second });
      expect(event?.place).toEqual({ latitude: -23.5614, longitude: -46.6559 });
    }, 15_000);

    const asked = testEvents.asked.filter(({ q }) => q.toLowerCase().includes('paulista'));
    expect(asked).toEqual([
      {
        q: 'Av. Paulista, 1578, São Paulo',
        country: null,
        userAgent: expect.stringMatching(/^Orkult\/\d/),
      },
    ]);
  });

  it('shows the address as text when nothing is found', async () => {
    const [ana] = ownerWith(0);
    const eventId = await testEvents.made(ana, { address: 'Lugar nenhum, 0' });
    await vi.waitFor(async () => {
      const { rows } = await testEvents.database.query('SELECT geo FROM events WHERE id = $1', [
        eventId,
      ]);
      expect(rows[0].geo).toBe('not_found');
    }, 15_000);
    const { event } = await testEvents.getEvent({ viewerId: ana, eventId });
    expect(event?.place).toBeUndefined();
    expect(event?.address).toBe('Lugar nenhum, 0');
  });

  it('waits longer after each failed lookup, keeps the line moving, and gives up at last', async () => {
    const [ana] = ownerWith(0);
    testEvents.places.set('Rua Quebrada, 5', 'broken');
    testEvents.places.set('Rua Boa, 6', { lat: 3, lon: 4 });
    const broken = await testEvents.made(ana, { address: 'Rua Quebrada, 5' });
    await vi.waitFor(
      () => expect(testEvents.asked.map(({ q }) => q)).toContain('Rua Quebrada, 5'),
      15_000,
    );
    const good = await testEvents.made(ana, { address: 'Rua Boa, 6' });
    await vi.waitFor(async () => {
      const { event } = await testEvents.getEvent({ viewerId: ana, eventId: good });
      expect(event?.place).toEqual({ latitude: 3, longitude: 4 });
    }, 15_000);
    expect(testEvents.asked.filter(({ q }) => q === 'Rua Quebrada, 5')).toHaveLength(1);

    // The last try: one more failure and the address stays as text.
    await testEvents.database.query(
      'UPDATE events SET place_tries = 7, place_after = now() WHERE id = $1',
      [broken],
    );
    await vi.waitFor(async () => {
      const { rows } = await testEvents.database.query('SELECT geo FROM events WHERE id = $1', [
        broken,
      ]);
      expect(rows[0].geo).toBe('not_found');
    }, 15_000);
    expect(testEvents.asked.filter(({ q }) => q === 'Rua Quebrada, 5')).toHaveLength(2);
  });

  it('looks a moved address up again, however old the event', async () => {
    const [ana] = ownerWith(0);
    testEvents.places.set('Rua Nova, 7', { lat: 5, lon: 6 });
    const eventId = await testEvents.made(ana, { address: 'Lugar nenhum, 0' });
    await vi.waitFor(async () => {
      const { rows } = await testEvents.database.query('SELECT geo FROM events WHERE id = $1', [
        eventId,
      ]);
      expect(rows[0].geo).toBe('not_found');
    }, 15_000);
    await testEvents.database.query(
      "UPDATE events SET created_at = now() - interval '5 days' WHERE id = $1",
      [eventId],
    );
    await testEvents.editEvent({
      ownerId: ana,
      eventId,
      draft: draft({ address: 'Rua Nova, 7' }),
    });
    await vi.waitFor(async () => {
      const { event } = await testEvents.getEvent({ viewerId: ana, eventId });
      expect(event?.place).toEqual({ latitude: 5, longitude: 6 });
    }, 15_000);
  });

  it('stops asking for a while once refused', async () => {
    const [ana] = ownerWith(0);
    testEvents.places.set('Rua Bloqueada, 1', 'refused');
    testEvents.places.set('Rua Depois, 2', { lat: 1, lon: 2 });
    const blocked = await testEvents.made(ana, { address: 'Rua Bloqueada, 1' });
    await vi.waitFor(
      () => expect(testEvents.asked.map(({ q }) => q)).toContain('Rua Bloqueada, 1'),
      15_000,
    );
    const later = await testEvents.made(ana, { address: 'Rua Depois, 2' });
    await new Promise((resolve) => setTimeout(resolve, 3_000));

    expect(testEvents.asked.filter(({ q }) => q === 'Rua Bloqueada, 1')).toHaveLength(1);
    expect(testEvents.asked.map(({ q }) => q)).not.toContain('Rua Depois, 2');
    for (const eventId of [blocked, later]) {
      const { event } = await testEvents.getEvent({ viewerId: ana, eventId });
      expect(event?.place).toBeUndefined();
    }
  });
});

it(`tells the guests of at most ${EVENT_CHANGES_PER_DAY} changes a day, even all at once`, async () => {
  const [ana, bia] = ownerWith(1);
  const eventId = await testEvents.made(ana, {}, [bia as string]);
  await testEvents.announced();
  const answers = await Promise.all(
    Array.from({ length: EVENT_CHANGES_PER_DAY + 5 }, (_, n) =>
      testEvents.editEvent({ ownerId: ana, eventId, draft: draft({ details: `mudança ${n}` }) }),
    ),
  );

  expect(
    answers.filter(({ denial }) => denial === DraftDenial.DRAFT_DENIAL_TOO_MANY_CHANGES),
  ).toHaveLength(5);
  expect(await testEvents.announced()).toHaveLength(EVENT_CHANGES_PER_DAY);
});

describe('someone leaving Orkult', () => {
  it('tells the guests of their events to come, takes all their events away and them off every guest list', async () => {
    const [ana, bia] = ownerWith(1);
    const theirs = await testEvents.made(bia as string, {}, [ana]);
    const invitedTo = await testEvents.made(ana, {}, [bia as string]);
    const past = await testEvents.made(bia as string, { title: 'Passado' }, [ana]);
    await testEvents.pass(past);
    await testEvents.announced();

    await testEvents.deleteAccount(bia as string);
    await vi.waitFor(async () => {
      const { event } = await testEvents.getEvent({ viewerId: ana, eventId: theirs });
      expect(event).toBeUndefined();
    }, 20_000);
    expect((await testEvents.getEvent({ viewerId: ana, eventId: past })).event).toBeUndefined();

    const { event } = await testEvents.getEvent({ viewerId: ana, eventId: invitedTo });
    expect(event?.guests.map(({ userId }) => userId)).toEqual([ana]);
    expect((await testEvents.announced()).map(({ announcement }) => announcement?.$case)).toEqual([
      'cancelled',
    ]);
    expect(
      (
        await testEvents.inviteGuests({
          ownerId: ana,
          eventId: invitedTo,
          userIds: [bia as string],
        })
      ).invitedIds,
    ).toEqual([]);
    await vi.waitFor(() => {
      expect(testEvents.receipts()).toEqual([{ userId: bia, service: 'events' }]);
    }, 10_000);
  });
});
