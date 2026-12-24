import { randomUUID } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { ReviewOutcome } from '@orkult/contracts/apps';
import { Action, DecideDenial, Queue } from '@orkult/contracts/moderation';
import { REPORTS_PER_DAY } from '@orkult/contracts/moderation-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { Role } from '@orkult/contracts/staff';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { workingDaysAfter } from '../src/cases/working-days.js';
import { startModeration, type TestModeration } from './support/moderation.js';

let testModeration: TestModeration;
let lu: string;

beforeAll(async () => {
  testModeration = await startModeration();
  lu = testModeration.newStaff(Role.ROLE_ADMINISTRATOR);
}, 120_000);

afterAll(() => testModeration.stop());

beforeEach(async () => {
  await testModeration.settle();
  await testModeration.database.query('DELETE FROM cases');
  await testModeration.announced();
  testModeration.asked.length = 0;
});

describe('reports', () => {
  test('become one case per content, with the copy of the first and each person once', async () => {
    const [ana, bia] = [testModeration.newPerson(), testModeration.newPerson()];
    const contentId = await testModeration.report({ reporterId: ana });
    await testModeration.report({ contentId, reporterId: ana });
    await testModeration.report({
      contentId,
      reporterId: bia,
      reason: Reason.REASON_VIOLENCE,
      evidence: { title: 'Mudou de nome', text: '', image: Buffer.alloc(0), lines: [] },
    });
    await testModeration.report({ contentId, reporterId: bia, reason: Reason.REASON_VIOLENCE });
    await testModeration.settle();

    const { cases } = await testModeration.listCases({
      staffId: lu,
      queue: Queue.QUEUE_OPEN,
      after: '',
    });
    expect(cases).toMatchObject([{ reporters: 2, illegal: false, takenBy: '' }]);
    const { evidence, reports } = await testModeration.getCase({
      staffId: lu,
      caseId: cases[0]?.caseId ?? '',
    });
    expect(evidence?.title).toBe('Odeio segundas');
    expect(Buffer.from(evidence?.image ?? [])).toEqual(Buffer.from([1, 2, 3]));
    expect(reports.map(({ reporterId }) => reporterId)).toEqual([ana, bia]);
  });

  test('of illegal content come first, then the most reported, then the oldest', async () => {
    const [ana, bia, caio] = [
      testModeration.newPerson(),
      testModeration.newPerson(),
      testModeration.newPerson(),
    ];
    const old = await testModeration.report({ reporterId: ana });
    const popular = await testModeration.report({ reporterId: ana });
    await testModeration.report({ contentId: popular, reporterId: bia });
    const recent = await testModeration.report({ reporterId: caio });
    const illegal = await testModeration.report({
      reporterId: caio,
      reason: Reason.REASON_CHILD_ABUSE,
    });
    await testModeration.settle();

    const { cases } = await testModeration.listCases({
      staffId: lu,
      queue: Queue.QUEUE_OPEN,
      after: '',
    });
    expect(cases.map(({ content }) => content?.id)).toEqual([illegal, popular, old, recent]);
    expect(cases[0]).toMatchObject({ illegal: true, held: true });
  });

  test('come a page at a time, none twice and none lost', async () => {
    const reporter = testModeration.newPerson();
    for (let index = 0; index < 29; index += 1)
      await testModeration.report({ reporterId: reporter });
    for (let index = 0; index < 5; index += 1) await testModeration.report({});
    await testModeration.settle();

    const first = await testModeration.listCases({
      staffId: lu,
      queue: Queue.QUEUE_OPEN,
      after: '',
    });
    const second = await testModeration.listCases({
      staffId: lu,
      queue: Queue.QUEUE_OPEN,
      after: first.next,
    });

    expect(first.cases).toHaveLength(30);
    expect(second).toMatchObject({ next: '' });
    const ids = [...first.cases, ...second.cases].map(({ caseId }) => caseId);
    expect(new Set(ids).size).toBe(34);
  });

  test(`past ${REPORTS_PER_DAY} a day, one person's reports are not counted`, async () => {
    const reporter = testModeration.newPerson();
    for (let index = 0; index <= REPORTS_PER_DAY; index += 1) {
      await testModeration.report({ reporterId: reporter });
    }
    await testModeration.settle();

    const { rows } = await testModeration.database.query(
      'SELECT count(*)::int AS count FROM reports WHERE reporter_id = $1',
      [reporter],
    );
    expect(rows[0].count).toBe(REPORTS_PER_DAY);
  });

  test('of someone pretending to be another person must be answered in 15 working days', async () => {
    const [fake, real] = [testModeration.newPerson(), testModeration.newPerson()];
    await testModeration.report({
      content: { kind: ContentKind.CONTENT_KIND_PROFILE, id: fake, authorId: fake, placeId: '' },
      reporterId: real,
      reason: Reason.REASON_IMPERSONATION,
      genuineProfileId: real,
    });
    await testModeration.settle();

    const { cases } = await testModeration.listCases({
      staffId: lu,
      queue: Queue.QUEUE_OPEN,
      after: '',
    });
    const { reports } = await testModeration.getCase({
      staffId: lu,
      caseId: cases[0]?.caseId ?? '',
    });
    expect(cases[0]?.dueAt).toEqual(workingDaysAfter(reports[0]?.reportedAt ?? new Date(), 15));
    expect(reports[0]?.genuineProfileId).toBe(real);
  });

  test('a reason the form of that content does not offer is not a case', async () => {
    await testModeration.report({
      reporterId: testModeration.newPerson(),
      reason: Reason.REASON_SPAM,
    });
    await testModeration.settle();

    expect(
      (await testModeration.listCases({ staffId: lu, queue: Queue.QUEUE_OPEN, after: '' })).cases,
    ).toEqual([]);
  });
});

describe('the panel', () => {
  test('answers only the staff, asking Equipe each time', async () => {
    const answer = testModeration.listCases({
      staffId: randomUUID(),
      queue: Queue.QUEUE_OPEN,
      after: '',
    });
    await expect(answer).rejects.toMatchObject({ code: status.PERMISSION_DENIED });
  });

  test('a case is held by whoever took it first; only they can decide it', async () => {
    const duda = testModeration.newStaff();
    const caseId = await openCase();

    const takers = await Promise.all([
      testModeration.takeCase({ staffId: lu, caseId }),
      testModeration.takeCase({ staffId: duda, caseId }),
    ]);
    const holder = takers[0]?.takenBy ?? '';
    expect(takers).toEqual([{ takenBy: holder }, { takenBy: holder }]);
    const other = holder === lu ? duda : lu;

    expect(await decide(other, caseId, Action.ACTION_DISMISS)).toEqual({
      denial: DecideDenial.DECIDE_DENIAL_NOT_TAKEN,
    });
    await testModeration.releaseCase({ staffId: holder, caseId });
    expect(await testModeration.takeCase({ staffId: other, caseId })).toEqual({ takenBy: other });
  });

  test('removing announces it to the owner and tells each reporter, once', async () => {
    const [ana, bia] = [testModeration.newPerson(), testModeration.newPerson()];
    const contentId = await testModeration.report({ reporterId: ana });
    const caseId = await openCase({ contentId, reporterId: bia });
    await testModeration.takeCase({ staffId: lu, caseId });

    const answers = await Promise.all([
      decide(lu, caseId, Action.ACTION_REMOVE),
      decide(lu, caseId, Action.ACTION_REMOVE),
    ]);

    expect(answers).toContainEqual({ denial: undefined });
    expect(answers).toContainEqual({ denial: DecideDenial.DECIDE_DENIAL_ALREADY_DECIDED });
    const content = {
      kind: ContentKind.CONTENT_KIND_COMMUNITY,
      id: contentId,
      authorId: '',
      placeId: '',
    };
    const events = (await testModeration.announced()).map(({ event }) => event);
    expect(events).toEqual([
      { $case: 'removed', value: { content } },
      {
        $case: 'closed',
        value: { kind: content.kind, reporterIds: expect.arrayContaining([ana, bia]), acted: true },
      },
    ]);
    const closed = await testModeration.listCases({
      staffId: lu,
      queue: Queue.QUEUE_CLOSED,
      after: '',
    });
    expect(closed.cases).toMatchObject([{ caseId, decision: Action.ACTION_REMOVE }]);
  });

  test('a suspension and a removal of the account go to Contas, with the author', async () => {
    const author = testModeration.newPerson();
    const first = await openCase({ authorId: author });
    const second = await openCase({ authorId: author });
    await testModeration.takeCase({ staffId: lu, caseId: first });
    await testModeration.takeCase({ staffId: lu, caseId: second });
    const until = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await decide(lu, first, Action.ACTION_SUSPEND, until);
    await decide(lu, second, Action.ACTION_REMOVE_ACCOUNT);

    expect(testModeration.asked).toEqual([
      { call: 'suspend', userId: author, until },
      { call: 'remove', userId: author },
    ]);
  });

  test('an account already gone is neither suspended nor removed, and the case stays open', async () => {
    const author = testModeration.newPerson();
    testModeration.gone.add(author);
    const caseId = await openCase({ authorId: author });
    await testModeration.takeCase({ staffId: lu, caseId });

    expect(await decide(lu, caseId, Action.ACTION_REMOVE_ACCOUNT)).toEqual({
      denial: DecideDenial.DECIDE_DENIAL_NOT_FOR_THIS,
    });
    const open = await testModeration.listCases({
      staffId: lu,
      queue: Queue.QUEUE_OPEN,
      after: '',
    });
    expect(open.cases).toMatchObject([{ caseId, decision: Action.ACTION_UNSPECIFIED }]);
  });

  test('what someone held who is no longer of the staff comes back by a manager', async () => {
    const [duda, bia] = [testModeration.newStaff(), testModeration.newStaff()];
    const caseId = await openCase();
    await testModeration.takeCase({ staffId: duda, caseId });
    testModeration.removeStaff(duda);

    await expect(decide(duda, caseId, Action.ACTION_DISMISS)).rejects.toMatchObject({
      code: status.PERMISSION_DENIED,
    });
    await testModeration.releaseCase({ staffId: bia, caseId });
    expect(await testModeration.takeCase({ staffId: bia, caseId })).toEqual({ takenBy: duda });
    await testModeration.releaseCase({ staffId: lu, caseId });
    expect(await testModeration.takeCase({ staffId: bia, caseId })).toEqual({ takenBy: bia });
  });

  test('refuses what does not fit the content', async () => {
    const profile = testModeration.newPerson();
    const ofProfile = await openCase({
      content: {
        kind: ContentKind.CONTENT_KIND_PROFILE,
        id: profile,
        authorId: profile,
        placeId: '',
      },
      reason: Reason.REASON_FAKE,
    });
    const ownerless = await openCase();
    await testModeration.takeCase({ staffId: lu, caseId: ofProfile });
    await testModeration.takeCase({ staffId: lu, caseId: ownerless });

    const notForThis = { denial: DecideDenial.DECIDE_DENIAL_NOT_FOR_THIS };
    expect(await decide(lu, ofProfile, Action.ACTION_REMOVE)).toEqual(notForThis);
    expect(
      await decide(lu, ownerless, Action.ACTION_SUSPEND, new Date(Date.now() + 60_000)),
    ).toEqual(notForThis);
    await expect(decide(lu, ofProfile, Action.ACTION_SUSPEND)).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
    expect(testModeration.asked).toEqual([]);
  });

  test('marking unsafe is announced to the service that owns the content', async () => {
    const contentId = await testModeration.report({ reporterId: testModeration.newPerson() });
    const caseId = await openCase({ contentId });
    await testModeration.takeCase({ staffId: lu, caseId });
    await decide(lu, caseId, Action.ACTION_MARK_UNSAFE);

    const marked = (await testModeration.announced()).map(({ event }) => event);
    expect(marked[0]).toMatchObject({
      $case: 'marked',
      value: { unsafe: true, content: { id: contentId } },
    });
  });

  test('someone new reporting a dismissed case opens it again; a removed one stays closed', async () => {
    const [ana, bia, caio] = [
      testModeration.newPerson(),
      testModeration.newPerson(),
      testModeration.newPerson(),
    ];
    const dismissed = await testModeration.report({ reporterId: ana });
    const removed = await testModeration.report({ reporterId: ana });
    await testModeration.settle();
    for (const { caseId, content } of (
      await testModeration.listCases({ staffId: lu, queue: Queue.QUEUE_OPEN, after: '' })
    ).cases) {
      await testModeration.takeCase({ staffId: lu, caseId });
      const action = content?.id === removed ? Action.ACTION_REMOVE : Action.ACTION_DISMISS;
      await decide(lu, caseId, action);
    }

    await testModeration.report({ contentId: dismissed, reporterId: ana });
    await testModeration.report({ contentId: removed, reporterId: bia });
    await testModeration.settle();
    expect(
      (await testModeration.listCases({ staffId: lu, queue: Queue.QUEUE_OPEN, after: '' })).cases,
    ).toEqual([]);

    // Only the reports since it opened again count: the reason is Caio's, not the old one.
    await testModeration.report({
      contentId: dismissed,
      reporterId: caio,
      reason: Reason.REASON_VIOLENCE,
    });
    await testModeration.settle();
    const open = await testModeration.listCases({
      staffId: lu,
      queue: Queue.QUEUE_OPEN,
      after: '',
    });
    expect(open.cases).toMatchObject([
      { content: { id: dismissed }, reporters: 1, decision: 0, reason: Reason.REASON_VIOLENCE },
    ]);
  });
});

test('opened again, a case shows the content as it is now, and whose it is', async () => {
  const [duda, eva] = [testModeration.newPerson(), testModeration.newPerson()];
  const contentId = randomUUID();
  const caseId = await openCase({ contentId, authorId: duda });
  await testModeration.takeCase({ staffId: lu, caseId });
  await decide(lu, caseId, Action.ACTION_DISMISS);

  await openCase({
    contentId,
    authorId: eva,
    evidence: { title: 'Nova', text: 'agora é outra', image: Buffer.from([4]), lines: [] },
  });

  expect(await testModeration.getCase({ staffId: lu, caseId })).toMatchObject({
    summary: { content: { authorId: eva }, decision: Action.ACTION_UNSPECIFIED },
    evidence: { title: 'Nova', text: 'agora é outra' },
  });
});

describe('the record of the staff', () => {
  test('is for whoever manages the team', async () => {
    const listing = testModeration.listAudit({ staffId: testModeration.newStaff(), after: '' });
    await expect(listing).rejects.toMatchObject({ code: status.PERMISSION_DENIED });
  });

  test('keeps every look and every decision, newest first', async () => {
    const caseId = await openCase();
    await testModeration.getCase({ staffId: lu, caseId });
    await testModeration.takeCase({ staffId: lu, caseId });
    await decide(lu, caseId, Action.ACTION_DISMISS, undefined, 'Só uma piada');

    const { entries } = await testModeration.listAudit({ staffId: lu, after: '' });
    expect(entries.slice(0, 3)).toMatchObject([
      { staffId: lu, what: 'dismissed', caseId, note: 'Só uma piada' },
      { staffId: lu, what: 'took', caseId },
      { staffId: lu, what: 'looked', caseId },
    ]);
  });

  test('cannot be changed or erased, not even by the service itself', async () => {
    const caseId = await openCase();
    await testModeration.getCase({ staffId: lu, caseId });

    await expect(
      testModeration.database.query("UPDATE audit SET what = 'nothing'"),
    ).rejects.toThrow();
    await expect(testModeration.database.query('DELETE FROM audit')).rejects.toThrow();
    await expect(testModeration.database.query('TRUNCATE audit')).rejects.toThrow();
  });

  test('a decided case goes after six months unless held; the record stays', async () => {
    const kept = await openCase();
    const gone = await openCase();
    for (const caseId of [kept, gone]) {
      await testModeration.takeCase({ staffId: lu, caseId });
      await decide(lu, caseId, Action.ACTION_DISMISS);
    }
    await testModeration.holdCase({ staffId: lu, caseId: kept, held: true });

    await testModeration.clean('0 seconds', '5 years');

    const { rows } = await testModeration.database.query('SELECT id::text FROM cases');
    expect(rows).toEqual([{ id: kept }]);
  });
});

test('someone leaving: their reports stay without their name, cases about them six months', async () => {
  const [ana, duda] = [testModeration.newPerson(), testModeration.newPerson()];
  const open = await testModeration.report({ reporterId: ana, authorId: duda });
  const held = await testModeration.report({
    reporterId: ana,
    authorId: duda,
    reason: Reason.REASON_CHILD_ABUSE,
  });
  const byDuda = await testModeration.report({ reporterId: duda });
  await testModeration.settle();

  await testModeration.deleteAccount(duda);
  await testModeration.deleteAccount(ana);

  await testModeration.erased(ana, duda);
  const cases = async () =>
    (
      await testModeration.database.query(
        `SELECT content_id AS "contentId", author_id AS "authorId",
                ARRAY(SELECT reporter_id FROM reports WHERE case_id = cases.id) AS reporters
         FROM cases ORDER BY content_id`,
      )
    ).rows;
  const byContent = (a: { contentId: string }, b: { contentId: string }) =>
    a.contentId.localeCompare(b.contentId);
  // Leaving does not escape a case: the open one about Duda is still there, without her id.
  expect(await cases()).toEqual(
    [
      { contentId: open, authorId: null, reporters: [null] },
      { contentId: held, authorId: null, reporters: [null] },
      { contentId: byDuda, authorId: null, reporters: [null] },
    ].sort(byContent),
  );

  // Six months on it goes; the one held for the law and the open one Duda reported stay.
  await testModeration.clean('0 seconds', '5 years');
  expect((await cases()).map(({ contentId }) => contentId)).toEqual([held, byDuda].sort());
});

test('the id of someone who left goes from the profile, the chat, the request and the page reported', async () => {
  const [ana, duda] = [testModeration.newPerson(), testModeration.newPerson()];
  const chat = {
    content: {
      kind: ContentKind.CONTENT_KIND_CONVERSATION,
      id: `${ana}:${duda}/${duda}`,
      authorId: duda,
      placeId: '',
    },
    reason: Reason.REASON_HATE,
    evidence: {
      title: '',
      text: '',
      image: Buffer.alloc(0),
      lines: [ana, duda].map((authorId) => ({ authorId, text: 'oi', saidAt: new Date(0) })),
    },
  };
  const asked = {
    content: {
      kind: ContentKind.CONTENT_KIND_FRIEND_REQUEST,
      id: `${duda}:${ana}`,
      authorId: duda,
      placeId: '',
    },
    reason: Reason.REASON_SPAM,
  };
  const onAnasPage = {
    content: {
      kind: ContentKind.CONTENT_KIND_SCRAP,
      id: randomUUID(),
      authorId: duda,
      placeId: ana,
    },
    reason: Reason.REASON_SPAM,
  };
  const kept = async (id: string) => {
    const { rows } = await testModeration.database.query(
      'SELECT to_jsonb(cases) AS row FROM cases',
    );
    const without = rows.map(({ row }) => ({ ...row, id: 0 }));
    return new RegExp(`["/:]${id}["/:]`).test(JSON.stringify(without));
  };
  await testModeration.report({
    reporterId: ana,
    content: {
      kind: ContentKind.CONTENT_KIND_PROFILE,
      id: duda,
      authorId: duda,
      placeId: '',
    },
    reason: Reason.REASON_FAKE,
  });
  await testModeration.report({ reporterId: ana, ...chat });
  await testModeration.report({ reporterId: ana, ...asked });
  await testModeration.report({ reporterId: ana, ...onAnasPage });
  await testModeration.settle();
  expect(await kept(ana)).toBe(true);

  await testModeration.deleteAccount(ana);
  await testModeration.erased(ana);
  expect(await kept(ana)).toBe(false);
  // Her reports, read only now, bring nothing of hers either.
  await testModeration.report({ reporterId: ana, ...chat });
  await testModeration.report({ reporterId: ana, ...asked });
  await testModeration.report({
    reporterId: ana,
    ...onAnasPage,
    content: { ...onAnasPage.content, id: randomUUID() },
  });
  await testModeration.settle();
  expect(await kept(ana)).toBe(false);

  await testModeration.deleteAccount(duda);
  await testModeration.erased(duda);
  expect(await kept(duda)).toBe(false);
  // Of a profile gone with its owner, only the archive is left to decide.
  const { rows } = await testModeration.database.query(
    'SELECT id::text FROM cases WHERE kind = $1',
    [ContentKind.CONTENT_KIND_PROFILE],
  );
  const caseId = rows[0].id;
  await testModeration.takeCase({ staffId: lu, caseId });
  expect(await decide(lu, caseId, Action.ACTION_MARK_UNSAFE)).toEqual({
    denial: DecideDenial.DECIDE_DENIAL_NOT_FOR_THIS,
  });
  expect(await decide(lu, caseId, Action.ACTION_DISMISS)).toEqual({});
});

test('a report that comes after someone left brings nothing of theirs back', async () => {
  const [ana, duda] = [testModeration.newPerson(), testModeration.newPerson()];
  await testModeration.deleteAccount(duda);
  await testModeration.deleteAccount(ana);
  await testModeration.erased(ana, duda);

  await testModeration.report({ reporterId: ana, authorId: duda });
  const byAna = await testModeration.report({ reporterId: ana });
  await testModeration.settle();

  const { rows } = await testModeration.database.query(
    `SELECT content_id AS "contentId", reporters,
            ARRAY(SELECT reporter_id FROM reports WHERE case_id = cases.id) AS reporterIds
     FROM cases`,
  );
  expect(rows).toEqual([{ contentId: byAna, reporters: 0, reporterids: [null] }]);
});

async function openCase(changes: Parameters<TestModeration['report']>[0] = {}): Promise<string> {
  const contentId = await testModeration.report({
    reporterId: testModeration.newPerson(),
    ...changes,
  });
  await testModeration.settle();
  return caseOf(changes.content?.id ?? contentId);
}

async function caseOf(contentId: string): Promise<string> {
  const { rows } = await testModeration.database.query(
    'SELECT id::text FROM cases WHERE content_id = $1',
    [contentId],
  );
  return rows[0].id;
}

function decide(staffId: string, caseId: string, action: Action, suspendUntil?: Date, note = '') {
  return testModeration.decide({ staffId, caseId, action, suspendUntil, note });
}

describe('apps waiting for the staff', () => {
  test('approved or refused once, by the staff only, and written down with the title', async () => {
    const staffId = testModeration.newStaff(Role.ROLE_ADMINISTRATOR);
    const someone = randomUUID();
    const pipoca = testModeration.newApp('Pipoca');
    const spam = testModeration.newApp('Ganhe Seguidores');

    await expect(testModeration.listPendingApps({ staffId: someone })).rejects.toMatchObject({
      code: status.PERMISSION_DENIED,
    });
    const { apps } = await testModeration.listPendingApps({ staffId });
    expect(apps.map(({ card }) => card?.title)).toEqual(['Pipoca', 'Ganhe Seguidores']);

    const sentAt = (appId: string) => apps.find(({ card }) => card?.appId === appId)?.sentAt ?? 0;
    const review = (appId: string, approved: boolean, refusal = '', seen = sentAt(appId)) =>
      testModeration.reviewApp({ staffId, appId, approved, refusal, sentAt: seen });

    // A refusal says why; someone outside the staff decides nothing.
    await expect(review(spam, false)).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
    await expect(
      testModeration.reviewApp({
        staffId: someone,
        appId: spam,
        approved: true,
        refusal: '',
        sentAt: sentAt(spam),
      }),
    ).rejects.toMatchObject({ code: status.PERMISSION_DENIED });
    // A card sent again since the staff saw it is looked at again.
    expect(await review(pipoca, true, '', sentAt(pipoca) - 1)).toEqual({
      outcome: ReviewOutcome.REVIEW_OUTCOME_CHANGED,
    });
    expect(await review(pipoca, true)).toEqual({ outcome: ReviewOutcome.REVIEW_OUTCOME_REVIEWED });
    expect(await review(pipoca, false, 'Tarde')).toEqual({
      outcome: ReviewOutcome.REVIEW_OUTCOME_ALREADY_DECIDED,
    });
    expect(testModeration.reviewed).toEqual([
      { staffId, appId: pipoca, approved: true, refusal: '', sentAt: sentAt(pipoca) },
    ]);

    // The record is written from what Apps tells, once however often it is read.
    const told = await testModeration.appReviewed({
      appId: pipoca,
      staffId,
      approved: true,
      title: 'Pipoca',
      refusal: '',
    });
    await testModeration.appReviewed(
      { appId: pipoca, staffId, approved: true, title: 'Pipoca', refusal: '' },
      told,
    );
    await testModeration.appReviewed({
      appId: spam,
      staffId,
      approved: false,
      title: 'Ganhe Seguidores',
      refusal: 'É spam',
    });
    await vi.waitFor(
      async () => {
        const { entries } = await testModeration.listAudit({ staffId, after: '' });
        const ours = entries.filter((entry) => entry.staffId === staffId);
        expect(ours.map(({ what, note, caseId }) => ({ what, note, caseId }))).toEqual([
          { what: 'refused app', note: `Ganhe Seguidores (${spam}): É spam`, caseId: '' },
          { what: 'approved app', note: `Pipoca (${pipoca})`, caseId: '' },
        ]);
      },
      { timeout: 20_000, interval: 200 },
    );
  });
});
