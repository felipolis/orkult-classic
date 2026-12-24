import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { AppsAnnouncement } from '@orkult/contracts/apps-events';
import { GuestAnswer, Privacy } from '@orkult/contracts/events';
import { type EventSummary, EventsAnnouncement } from '@orkult/contracts/events-announcements';
import { MediaEvent } from '@orkult/contracts/media-events';
import type { Update } from '@orkult/contracts/notifications';
import { ProfileEvent } from '@orkult/contracts/profiles-events';
import { TestimonialsEvent } from '@orkult/contracts/testimonials-events';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { startNotifications } from './support/notifications.js';

let testNotifications: Awaited<ReturnType<typeof startNotifications>>;

beforeAll(async () => {
  testNotifications = await startNotifications({});
}, 180_000);

afterAll(async () => {
  await testNotifications.stop();
});

/** Fresh people for each test, so no test sees another's updates. */
let lastId = 7_000;
function newPeople(count: number): string[] {
  return Array.from({ length: count }, () => {
    lastId += 1;
    return String(lastId);
  });
}

let ana: string;
let bia: string;
let caio: string;
beforeEach(() => {
  [ana, bia, caio] = newPeople(3) as [string, string, string];
  testNotifications.befriend(bia, ana);
  testNotifications.befriend(bia, caio);
});

async function media(ownerId: string, event: NonNullable<MediaEvent['event']>, id = randomUUID()) {
  await testNotifications.kafka.send('media', MediaEvent.encode({ event }).finish(), id, ownerId);
}

async function profile(userId: string, event: NonNullable<ProfileEvent['event']>) {
  await testNotifications.kafka.send(
    'profiles',
    ProfileEvent.encode({ event }).finish(),
    randomUUID(),
    userId,
  );
}

async function testimonials(ownerId: string, event: NonNullable<TestimonialsEvent['event']>) {
  await testNotifications.kafka.send(
    'testimonials',
    TestimonialsEvent.encode({ event }).finish(),
    randomUUID(),
    ownerId,
  );
}

async function photos(ownerId: string, albumId: string, count: number) {
  for (let photo = 0; photo < count; photo++) {
    await media(ownerId, {
      $case: 'photosAdded',
      value: { ownerId, albumId, photoIds: [randomUUID()] },
    });
  }
}

async function status(userId: string, text: string) {
  await profile(userId, { $case: 'statusSet', value: { userId, text } });
}

async function box(viewerId: string, after?: string) {
  return testNotifications.listUpdates({ viewerId, ...(after ? { after } : {}) });
}

/** Waits until the box holds this many updates, and gives them. */
async function boxWith(viewerId: string, count: number): Promise<Update[]> {
  return vi.waitFor(async () => {
    const { updates } = await box(viewerId);
    expect(updates).toHaveLength(count);
    return updates;
  }, 20_000);
}

/** Lets the events sent so far be read: what should not arrive has had its chance. */
async function settle(userId: string) {
  const marker = `settled ${randomUUID()}`;
  await status(userId, marker);
  await vi.waitFor(async () => {
    const { updates } = await testNotifications.listMyUpdates({ ownerId: userId });
    expect(updates.map(({ what }) => what?.$case === 'status' && what.value.html)).toContain(
      marker,
    );
  }, 20_000);
}

test('photos added to an album within an hour are one update, for every friend who sees it', async () => {
  const albumId = randomUUID();
  testNotifications.album(albumId, 'Praia');
  await photos(bia, albumId, 3);

  for (const friend of [ana, caio]) {
    await vi.waitFor(async () => {
      const { updates } = await box(friend);
      expect(updates).toMatchObject([
        {
          actorId: bia,
          what: { $case: 'photos', value: { albumId, albumTitle: 'Praia', count: 3 } },
        },
      ]);
    }, 20_000);
  }
  expect(await testNotifications.liveNotices(ana)).toBeGreaterThan(0);
  const { updates: own } = await testNotifications.listMyUpdates({ ownerId: bia });
  expect(own).toHaveLength(1);
  // Bia is no friend of her own: her box is empty.
  expect((await box(bia)).updates).toEqual([]);
});

test('the same event read twice is one update, counted once', async () => {
  const albumId = randomUUID();
  testNotifications.album(albumId, 'Festa');
  const event = {
    $case: 'photosAdded' as const,
    value: { ownerId: bia, albumId, photoIds: [randomUUID()] },
  };
  const id = randomUUID();
  await media(bia, event, id);
  await media(bia, event, id);
  await settle(bia);

  const updates = await boxWith(ana, 2);
  expect(updates.find(({ what }) => what?.$case === 'photos')?.what).toMatchObject({
    value: { count: 1 },
  });
});

test('an album of chosen friends goes only to them, and an album that is gone to nobody', async () => {
  const chosen = randomUUID();
  testNotifications.album(chosen, 'Só para a Ana', [ana]);
  await photos(bia, chosen, 1);
  // Unknown to Mídia: deleted meanwhile, or the album of scraps.
  await photos(bia, randomUUID(), 1);
  await settle(bia);

  expect((await boxWith(ana, 2)).map(({ what }) => what?.$case)).toEqual(['status', 'photos']);
  expect((await boxWith(caio, 1)).map(({ what }) => what?.$case)).toEqual(['status']);
});

test('only the fields a save changed are news, and a save that changed nothing is none', async () => {
  await profile(bia, {
    $case: 'fieldsUpdated',
    value: {
      userId: bia,
      tab: 'social',
      fields: [
        { name: 'city', values: ['London'], audience: 2 },
        { name: 'children', values: ['no'], audience: 2 },
      ],
      changed: ['city'],
    },
  });
  // Saved again as it was: the same fields, none of them changed.
  await profile(bia, {
    $case: 'fieldsUpdated',
    value: {
      userId: bia,
      tab: 'social',
      fields: [
        { name: 'city', values: ['London'], audience: 2 },
        { name: 'children', values: ['no'], audience: 2 },
      ],
      changed: [],
    },
  });
  await status(bia, '');
  await settle(bia);

  const updates = await boxWith(ana, 2);
  expect(updates[1]?.what).toEqual({
    $case: 'profile',
    value: { tab: 'social', fields: [{ name: 'city', values: ['London'] }] },
  });
});

test('an album its owner narrows leaves the boxes of those who no longer see it', async () => {
  const albumId = randomUUID();
  testNotifications.album(albumId, 'Casamento');
  await photos(bia, albumId, 2);
  await boxWith(ana, 1);
  await boxWith(caio, 1);

  testNotifications.album(albumId, 'Casamento', [caio]);
  await boxWith(ana, 0);
  await boxWith(caio, 1);
});

test('a profile update whose value changed or stopped being shared is taken back', async () => {
  const saveCity = (fields: { name: string; values: string[]; audience: number }[]) =>
    profile(bia, {
      $case: 'fieldsUpdated',
      value: { userId: bia, tab: 'general', fields, changed: fields.map(({ name }) => name) },
    });
  await saveCity([{ name: 'city', values: ['London'], audience: 2 }]);
  await boxWith(ana, 1);

  // Changed: the old value goes, the new one comes.
  await saveCity([{ name: 'city', values: ['Paris'], audience: 2 }]);
  await vi.waitFor(async () => {
    const { updates } = await box(ana);
    expect(updates.map(({ what }) => what)).toEqual([
      {
        $case: 'profile',
        value: { tab: 'general', fields: [{ name: 'city', values: ['Paris'] }] },
      },
    ]);
  }, 20_000);

  // Now "só eu": the event leaves it out, and nothing of it is left.
  await profile(bia, {
    $case: 'fieldsUpdated',
    value: { userId: bia, tab: 'general', fields: [], changed: [] },
  });
  await boxWith(ana, 0);
  expect((await testNotifications.listMyUpdates({ ownerId: bia })).updates).toEqual([]);
});

test('photos added after their batch was hidden make a new update', async () => {
  const albumId = randomUUID();
  testNotifications.album(albumId, 'Férias');
  await photos(bia, albumId, 2);
  const [hidden] = await boxWith(ana, 1);
  await testNotifications.hideUpdate({ ownerId: bia, updateId: hidden?.id ?? '' });
  await boxWith(ana, 0);

  await photos(bia, albumId, 1);
  const [update] = await boxWith(ana, 1);
  expect(update?.id).not.toBe(hidden?.id);
  expect(update?.what).toMatchObject({ value: { count: 1 } });
});

test("a group deleted after it was chosen filters nothing, and only a group of one's own is chosen", async () => {
  testNotifications.group('92', caio, [bia]);
  await expect(
    testNotifications.chooseUpdatesGroup({ userId: ana, groupId: '92' }),
  ).rejects.toThrow();

  const [duda] = newPeople(1) as [string];
  testNotifications.befriend(ana, duda);
  await status(bia, 'oi');
  await status(duda, 'olá');
  await boxWith(ana, 2);
  testNotifications.group('93', ana, [duda]);
  await testNotifications.chooseUpdatesGroup({ userId: ana, groupId: '93' });
  await boxWith(ana, 1);

  testNotifications.deleteGroup('93');
  await boxWith(ana, 2);
});

test('whoever stops being a friend, or is left out of the group chosen, leaves the box', async () => {
  const [duda] = newPeople(1) as [string];
  testNotifications.befriend(ana, duda);
  await status(bia, 'na praia');
  await status(duda, 'no trabalho');
  await boxWith(ana, 2);

  testNotifications.group('91', ana, [duda]);
  await testNotifications.chooseUpdatesGroup({ userId: ana, groupId: '91' });
  expect((await box(ana)).updates.map(({ actorId }) => actorId)).toEqual([duda]);
  // Saving "configurações" keeps the group of the home, and choosing a group keeps the rest.
  await testNotifications.saveUpdateSettings({
    userId: ana,
    hideMyUpdates: false,
    hideFriendsUpdates: true,
  });
  expect((await testNotifications.getSettings({ userId: ana })).settings).toMatchObject({
    hideFriendsUpdates: true,
    updatesGroupId: '91',
  });
  await testNotifications.chooseUpdatesGroup({ userId: ana });
  const settings = (await testNotifications.getSettings({ userId: ana })).settings;
  expect(settings?.hideFriendsUpdates).toBe(true);
  expect(settings?.updatesGroupId).toBeUndefined();
  testNotifications.unfriend(ana, duda);
  expect((await box(ana)).updates.map(({ actorId }) => actorId)).toEqual([bia]);
});

test("a friend's own page has their updates, by the same rules as the box", async () => {
  const [stranger] = newPeople(1) as [string];
  const ofBia = async (viewerId: string) =>
    (await testNotifications.listFriendUpdates({ viewerId, friendId: bia })).updates;
  const chosen = randomUUID();
  testNotifications.album(chosen, 'Só para a Ana', [ana]);
  await status(bia, 'na página dela');
  await photos(bia, chosen, 1);

  await vi.waitFor(async () => expect(await ofBia(ana)).toHaveLength(2), 20_000);
  expect((await ofBia(caio)).map(({ what }) => what?.$case)).toEqual(['status']);
  expect(await ofBia(stranger)).toEqual([]);

  await testNotifications.saveUpdateSettings({
    userId: bia,
    hideMyUpdates: true,
    hideFriendsUpdates: false,
  });
  expect(await ofBia(ana)).toEqual([]);
});

test('what was removed leaves every box: album, video, testimonial', async () => {
  const albumId = randomUUID();
  const videoId = randomUUID();
  const testimonialId = randomUUID();
  testNotifications.album(albumId, 'Viagem');
  await photos(bia, albumId, 1);
  await media(bia, { $case: 'videoAdded', value: { videoId, ownerId: bia, title: 'Show' } });
  await testimonials(bia, {
    $case: 'accepted',
    value: { testimonialId, authorId: caio, ownerId: bia },
  });
  await boxWith(ana, 3);

  await media(bia, { $case: 'albumDeleted', value: { albumId, ownerId: bia } });
  await media(bia, { $case: 'videoRemoved', value: { videoId, ownerId: bia } });
  await testimonials(bia, { $case: 'removed', value: { testimonialId, ownerId: bia } });

  await boxWith(ana, 0);
  expect((await testNotifications.listMyUpdates({ ownerId: bia })).updates).toEqual([]);
});

test('one hides an update of their own, never one of someone else', async () => {
  await status(bia, 'primeiro');
  await status(caio, 'do caio');
  const [update] = await boxWith(ana, 1);
  await boxWith(bia, 1);

  await testNotifications.hideUpdate({ ownerId: caio, updateId: update?.id ?? '' });
  expect(await boxWith(ana, 1)).toHaveLength(1);

  await testNotifications.hideUpdate({ ownerId: bia, updateId: update?.id ?? '' });
  await testNotifications.hideUpdate({ ownerId: bia, updateId: update?.id ?? '' });
  await boxWith(ana, 0);
  expect((await testNotifications.listMyUpdates({ ownerId: bia })).updates).toEqual([]);
});

test('"ocultar atualizações" stops new ones and takes the old ones out', async () => {
  await status(bia, 'antes');
  await boxWith(ana, 1);

  await testNotifications.saveUpdateSettings({
    userId: bia,
    hideMyUpdates: true,
    hideFriendsUpdates: false,
  });
  await boxWith(ana, 0);
  await status(bia, 'depois');
  await wait(2_000);
  expect((await testNotifications.listMyUpdates({ ownerId: bia })).updates).toHaveLength(1);
});

test('ten at a time, newest first, and the next page starts after the last', async () => {
  for (let each = 1; each <= 12; each++) await status(bia, `status ${each}`);
  const texts = (updates: Update[]) =>
    updates.map(({ what }) => (what?.$case === 'status' ? what.value.html : ''));
  // Ten may be in before the twelfth: the page is read again until the newest is on top.
  const first = await vi.waitFor(async () => {
    const page = await box(ana);
    expect(page.updates).toHaveLength(10);
    expect(texts(page.updates)[0]).toBe('status 12');
    expect(page.next).toBe(page.updates.at(-1)?.id);
    return page;
  }, 20_000);

  const second = await box(ana, first.next);
  expect(texts(second.updates)).toEqual(['status 2', 'status 1']);
  expect(second.next).toBeUndefined();
  expect(
    (await testNotifications.listUpdates({ viewerId: ana, since: Date.now() + 60_000 })).updates,
  ).toEqual([]);
});

test('someone who left: their box goes, and their updates leave the boxes of friends', async () => {
  await status(bia, 'tchau');
  await status(caio, 'oi, Bia');
  await boxWith(ana, 1);
  await boxWith(bia, 1);

  await testNotifications.kafka.send(
    'accounts',
    AccountEvent.encode({ event: { $case: 'deleted', value: { userId: bia } } }).finish(),
  );

  await boxWith(ana, 0);
  await boxWith(bia, 0);
});

test('someone who left gets no copy, even while friends still list them', async () => {
  await status(bia, 'antes');
  await boxWith(ana, 1);
  await testNotifications.kafka.send(
    'accounts',
    AccountEvent.encode({ event: { $case: 'deleted', value: { userId: ana } } }).finish(),
  );
  await boxWith(ana, 0);

  // Amigos has not dropped the friendship yet: Bia's next update still lists Ana.
  // A copy is written, and taken back a moment later.
  await status(bia, 'depois');
  await settle(bia);
  await boxWith(ana, 0);
});

test('a thousand friends get their copy', async () => {
  const friends = newPeople(1_000);
  for (const friend of friends) testNotifications.befriend(ana, friend);
  await status(ana, 'para todos');

  await vi.waitFor(async () => {
    const boxes = await Promise.all(
      [friends[0], friends[499], friends[999]].map((id) => box(id ?? '')),
    );
    expect(boxes.map(({ updates }) => updates.length)).toEqual([1, 1, 1]);
  }, 30_000);
});

test('"vai a" reaches friends for an event they may see, and leaves once the person is not going', async () => {
  const [owner = ''] = newPeople(1);
  const event = (privacy: Privacy): EventSummary => ({
    eventId: randomUUID(),
    ownerId: owner,
    title: 'Churrasco',
    privacy,
    date: '2026-12-27',
    time: '',
  });
  const announce = (
    summary: EventSummary,
    announcement: NonNullable<EventsAnnouncement['announcement']>,
  ) =>
    testNotifications.kafka.send(
      'events',
      EventsAnnouncement.encode({ announcement }).finish(),
      randomUUID(),
      `event:${summary.eventId}`,
    );
  const answer = (summary: EventSummary, value: GuestAnswer) =>
    announce(summary, { $case: 'answered', value: { event: summary, userId: bia, answer: value } });
  const open = event(Privacy.PRIVACY_OPEN);
  const secret = event(Privacy.PRIVACY_PRIVATE);

  await answer(secret, GuestAnswer.GUEST_ANSWER_YES);
  await answer(open, GuestAnswer.GUEST_ANSWER_YES);
  const [going] = await boxWith(ana, 1);
  expect(going?.what).toEqual({
    $case: 'going',
    value: { eventId: open.eventId, title: 'Churrasco' },
  });
  // The owner's open pages are told of each answer.
  await vi.waitFor(async () => expect(await testNotifications.liveNotices(owner)).toBe(2), 20_000);

  await answer(open, GuestAnswer.GUEST_ANSWER_MAYBE);
  await boxWith(ana, 0);
  await answer(open, GuestAnswer.GUEST_ANSWER_YES);
  await boxWith(ana, 1);
  await announce(open, {
    $case: 'cancelled',
    value: { event: { ...open }, guestIds: [bia], goingIds: [bia] },
  });
  await boxWith(ana, 0);
  await settle(bia);
  expect((await box(ana)).updates.map(({ what }) => what?.$case)).toEqual(['status']);

  // Made private, those going stop showing; open again, they show once, however often it is said.
  // (The status above, which marked the moment, stays in the box.)
  const party = event(Privacy.PRIVACY_PUBLIC);
  await answer(party, GuestAnswer.GUEST_ANSWER_YES);
  await boxWith(ana, 2);
  const changed = (privacy: Privacy) =>
    announce(party, {
      $case: 'changed',
      value: { event: { ...party, privacy }, guestIds: [bia], goingIds: [bia], told: false },
    });
  await changed(Privacy.PRIVACY_PRIVATE);
  await boxWith(ana, 1);
  await changed(Privacy.PRIVACY_OPEN);
  await changed(Privacy.PRIVACY_OPEN);
  await boxWith(ana, 2);
  await settle(bia);
  expect((await box(ana)).updates.filter(({ what }) => what?.$case === 'going')).toHaveLength(1);
});

test("an app's updates reach friends in its words, and go when the app is removed or taken down", async () => {
  const apps = (key: string, announcement: NonNullable<AppsAnnouncement['announcement']>) =>
    testNotifications.kafka.send(
      'apps',
      AppsAnnouncement.encode({ announcement }).finish(),
      randomUUID(),
      key,
    );
  const activity = (appId: string, title: string) =>
    apps(bia, { $case: 'activity', value: { userId: bia, appId, appTitle: 'Xis ou Bola', title } });
  const game = randomUUID();
  const quiz = randomUUID();

  await activity(game, 'venceu Ana no Xis ou Bola');
  await activity(quiz, 'fez um quiz: quanto você me conhece?');
  const updates = await boxWith(caio, 2);
  expect(updates.map(({ what }) => what)).toContainEqual({
    $case: 'app',
    value: { appId: game, appTitle: 'Xis ou Bola', title: 'venceu Ana no Xis ou Bola' },
  });

  // Removed by Bia: that app's updates go, the other app's stay.
  await apps(bia, { $case: 'removed', value: { userId: bia, appId: quiz } });
  await boxWith(caio, 1);
  // Taken down for everyone.
  await apps(game, { $case: 'unlisted', value: { appId: game } });
  await boxWith(caio, 0);
  await boxWith(ana, 0);
});
