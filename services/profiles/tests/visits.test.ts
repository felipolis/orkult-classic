import { RECENT_VISITORS } from '@orkult/contracts/people-rules';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { VisitsService } from '../src/visits/visits.service.js';
import { newPerson as makePerson } from './support/people.js';
import { startProfiles, type TestProfiles, untilRead } from './support/profiles.js';

let testProfiles: TestProfiles;
let visits: VisitsService;

beforeAll(async () => {
  testProfiles = await startProfiles();
  visits = testProfiles.service.get(VisitsService);
}, 180_000);

afterAll(() => testProfiles.stop());

const newPerson = () => makePerson(testProfiles);
const DAY_MS = 24 * 60 * 60 * 1_000;
const MONDAY = new Date('2008-06-16T10:00:00Z');
const on = (days: number, hours = 0) =>
  new Date(MONDAY.getTime() + days * DAY_MS + hours * 3_600_000);

describe('visitors', () => {
  test('come the next day, most recent first and each once; every visit counts', async () => {
    const [owner, ana, bia] = [await newPerson(), await newPerson(), await newPerson()];
    await visits.record(owner, ana, on(0, 1));
    await visits.record(owner, bia, on(0, 2));
    await visits.record(owner, ana, on(0, 3));
    await visits.record(owner, owner, on(0, 4));

    // Both the list and the views wait for the next day.
    expect(await visits.recent(owner, on(0, 5))).toMatchObject({
      views: 0,
      visitorIds: [],
      hidesVisits: false,
    });
    expect(await visits.recent(owner, on(1))).toMatchObject({
      views: 3,
      visitorIds: [ana, bia],
      hidesVisits: false,
    });
  });

  test('are made once a day: a visit today waits for tomorrow', async () => {
    const [owner, ana, bia] = [await newPerson(), await newPerson(), await newPerson()];
    await visits.record(owner, ana, on(0));
    expect((await visits.recent(owner, on(1))).visitorIds).toEqual([ana]);

    await visits.record(owner, bia, on(1, 1));
    expect(await visits.recent(owner, on(1, 2))).toMatchObject({
      views: 1,
      visitorIds: [ana],
      hidesVisits: false,
    });
    expect(await visits.recent(owner, on(2))).toMatchObject({
      views: 2,
      visitorIds: [bia, ana],
      hidesVisits: false,
    });
  });

  test(`at most ${RECENT_VISITORS}, looking back over the days`, async () => {
    const owner = await newPerson();
    const visitors = await Promise.all(Array.from({ length: 12 }, () => newPerson()));
    for (const [index, visitor] of visitors.entries()) {
      await visits.record(owner, visitor, on(index % 3, index));
    }
    const { visitorIds, views } = await visits.recent(owner, on(5));
    expect(views).toBe(12);
    expect(visitorIds).toHaveLength(RECENT_VISITORS);
    // The day before is read first: visitors 2, 5, 8 and 11, then the days before it.
    expect(visitorIds.slice(0, 4)).toEqual([visitors[11], visitors[8], visitors[5], visitors[2]]);
  });

  test('many visits at once count each, and list the visitor once', async () => {
    const [owner, ana] = [await newPerson(), await newPerson()];
    await Promise.all(
      Array.from({ length: 20 }, (_, index) => visits.record(owner, ana, on(0, index / 10))),
    );
    expect(await visits.recent(owner, on(1))).toMatchObject({
      views: 20,
      visitorIds: [ana],
      hidesVisits: false,
    });
  });

  test('through gRPC, a visit of today is listed tomorrow', async () => {
    const [owner, ana] = [await newPerson(), await newPerson()];
    await testProfiles.recordVisit({ ownerId: owner, visitorId: ana });
    expect(await testProfiles.getVisitors({ ownerId: owner })).toEqual({
      views: 0,
      viewsLastWeek: 0,
      viewsYesterday: 0,
      visitorIds: [],
      hidesVisits: false,
      countedSince: expect.any(Date),
    });
  });
});

describe('the views by day', () => {
  test('last week is the seven days up to yesterday, and today waits', async () => {
    const [owner, ana] = [await newPerson(), await newPerson()];
    await visits.record(owner, ana, on(0));
    for (const hour of [1, 2]) await visits.record(owner, ana, on(1, hour));
    for (const hour of [1, 2, 3]) await visits.record(owner, ana, on(7, hour));
    await visits.record(owner, ana, on(8));

    expect(await visits.recent(owner, on(8, 1))).toMatchObject({
      views: 6,
      viewsLastWeek: 5,
      viewsYesterday: 3,
    });
    // Kept for the day: another visit changes nothing until tomorrow.
    await visits.record(owner, ana, on(8, 2));
    expect(await visits.recent(owner, on(8, 3))).toMatchObject({
      views: 6,
      viewsLastWeek: 5,
      viewsYesterday: 3,
    });
    expect(await visits.recent(owner, on(9))).toMatchObject({
      views: 8,
      viewsLastWeek: 5,
      viewsYesterday: 2,
    });
  });

  test('a day without visits is zero, and the total never goes down', async () => {
    const [owner, ana] = [await newPerson(), await newPerson()];
    await visits.record(owner, ana, on(0));
    await visits.recent(owner, on(1));
    expect(await visits.recent(owner, on(20))).toMatchObject({
      views: 1,
      viewsLastWeek: 0,
      viewsYesterday: 0,
    });
  });

  test('whoever hides their visits still sees the numbers', async () => {
    const [owner, ana] = [await newPerson(), await newPerson()];
    await testProfiles.setHidesVisits({ userId: owner, hides: true });
    await visits.record(owner, ana, on(0));
    expect(await visits.recent(owner, on(1))).toMatchObject({
      views: 1,
      viewsLastWeek: 1,
      viewsYesterday: 1,
      visitorIds: [],
      hidesVisits: true,
    });
  });
});

describe('ocultar visitas', () => {
  test('whoever hides is counted but never named, and sees no names on their own page', async () => {
    const [owner, ana, bia] = [await newPerson(), await newPerson(), await newPerson()];
    await testProfiles.setHidesVisits({ userId: ana, hides: true });
    await visits.record(owner, ana, on(0, 1));
    await visits.record(owner, bia, on(0, 2));
    await visits.record(ana, bia, on(0, 3));

    expect(await visits.recent(owner, on(1))).toMatchObject({
      views: 2,
      visitorIds: [bia],
      hidesVisits: false,
    });
    expect(await visits.recent(ana, on(1))).toMatchObject({
      views: 1,
      visitorIds: [],
      hidesVisits: true,
    });
  });

  test('visits paid before hiding leave the lists at once, and come back on showing', async () => {
    const [owner, ana, bia] = [await newPerson(), await newPerson(), await newPerson()];
    await visits.record(owner, ana, on(0, 1));
    await visits.record(owner, bia, on(0, 2));
    expect((await visits.recent(owner, on(1))).visitorIds).toEqual([bia, ana]);

    await testProfiles.setHidesVisits({ userId: ana, hides: true });
    expect((await visits.recent(owner, on(1, 1))).visitorIds).toEqual([bia]);
    expect((await visits.recent(owner, on(2))).visitorIds).toEqual([bia]);

    await testProfiles.setHidesVisits({ userId: ana, hides: false });
    expect((await visits.recent(owner, on(3))).visitorIds).toEqual([bia, ana]);
  });
});

describe('leaving Orkult', () => {
  test('takes the visitors along, even a visit paid while the profile was erased', async () => {
    const [leaving, ana] = [await newPerson(), await newPerson()];
    await visits.record(leaving, ana);
    await Promise.all([
      testProfiles.deleteAccount(leaving),
      ...Array.from({ length: 5 }, () => visits.record(leaving, ana)),
    ]);
    await untilRead(async () => {
      expect((await testProfiles.getProfile({ ownerId: leaving })).profile).toBeUndefined();
    });
    await visits.record(leaving, ana);
    const tomorrow = new Date(Date.now() + DAY_MS);
    await untilRead(async () => {
      expect(await visits.recent(leaving, tomorrow)).toMatchObject({
        views: 0,
        viewsLastWeek: 0,
        viewsYesterday: 0,
        visitorIds: [],
        hidesVisits: false,
      });
    });
  });
});
