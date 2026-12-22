import { randomUUID } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import {
  ACTIVITIES_PER_DAY,
  APP_MESSAGES_PER_DAY,
  MAX_APP_DATA_BYTES,
  MAX_APPS,
} from '@orkult/contracts/app-rules';
import {
  ActivityDenial,
  AddDenial,
  AppState,
  CardDenial,
  DataDenial,
  Group,
  MessageDenial,
  RateDenial,
  ReviewOutcome,
  View,
} from '@orkult/contracts/apps';
import type { AppListed } from '@orkult/contracts/apps-events';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { Cassandra } from '@orkult/service-kit';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { Tokens } from '../src/frames/tokens.js';
import { type Apps, SITE, STAFF_ID, startApps } from './support/apps.js';

let apps: Apps;

beforeAll(async () => {
  apps = await startApps();
}, 240_000);

afterAll(async () => {
  await apps?.stop();
});

/** The code a refused call came back with. */
async function codeOf(call: Promise<unknown>): Promise<number | undefined> {
  try {
    await call;
    return undefined;
  } catch (error) {
    return (error as { code?: number }).code;
  }
}

describe('sending an app', () => {
  test('reads its card, and only its developer sees it until the staff approve it', async () => {
    const edu = apps.newPerson();
    const ana = apps.newPerson();
    const path = randomUUID();
    const made = await apps.registerApp({
      developerId: edu,
      cardUrl: apps.card(path, {
        developer: edu,
        title: '  Mimos ',
        description: 'Presentes   de mentira.',
      }),
    });
    expect(made.outcome?.$case).toBe('appId');
    const appId = String(made.outcome?.value);

    const own = await apps.getApp({ viewerId: edu, appId });
    expect(own.card).toMatchObject({
      title: 'Mimos',
      author: 'Edu',
      description: 'Presentes de mentira.',
      thumbnailUrl: `${apps.developerSite}/${path}/logo.png`,
      state: AppState.APP_STATE_PENDING,
    });
    expect((await apps.getApp({ viewerId: ana, appId })).card).toBeUndefined();
    expect((await apps.add(ana, appId)).denial).toBe(AddDenial.ADD_DENIAL_NO_SUCH_APP);
    // Nor does its developer rate it.
    expect(await apps.rateApp({ userId: edu, appId, stars: 5, comment: '' })).toEqual({
      denial: RateDenial.RATE_DENIAL_OWN_APP,
    });
    // Its developer tries it out as anyone would.
    expect((await apps.add(edu, appId)).denial).toBeUndefined();
    const { popular } = await apps.directory({ viewerId: ana, page: 0 });
    expect(popular.map((card) => card.appId)).not.toContain(appId);

    const { apps: waiting } = await apps.pendingApps({});
    expect(waiting.find((app) => app.card?.appId === appId)).toMatchObject({
      canvasUrl: `${apps.developerSite}/${path}/canvas.html`,
      profileUrl: `${apps.developerSite}/${path}/profile.html`,
    });
    await apps.announced();
    expect(await apps.review(appId, true)).toEqual({
      outcome: ReviewOutcome.REVIEW_OUTCOME_REVIEWED,
    });
    expect(await apps.review(appId, true)).toEqual({
      outcome: ReviewOutcome.REVIEW_OUTCOME_ALREADY_DECIDED,
    });
    expect((await apps.getApp({ viewerId: ana, appId })).card?.state).toBe(
      AppState.APP_STATE_APPROVED,
    );
    expect(await apps.announced()).toEqual([
      {
        key: appId,
        $case: 'reviewed',
        value: { appId, staffId: STAFF_ID, approved: true, title: 'Mimos', refusal: '' },
      },
      {
        key: appId,
        $case: 'listed',
        value: {
          appId,
          title: 'Mimos',
          author: 'Edu',
          description: 'Presentes de mentira.',
          thumbnailUrl: `${apps.developerSite}/${path}/logo.png`,
          version: expect.any(Number),
        },
      },
    ]);
  });

  test('refuses what is not a card, or is not on a site cards are read from', async () => {
    const edu = apps.newPerson();
    const register = (cardUrl: string) => apps.registerApp({ developerId: edu, cardUrl });
    const denialOf = async (cardUrl: string) => (await register(cardUrl)).outcome?.value;

    expect(await denialOf('http://127.0.0.1:4732/card.xml')).toBe(
      CardDenial.CARD_DENIAL_UNREACHABLE,
    );
    // Not HTTPS; a name pointing inside, found out only when connecting.
    expect(await denialOf('http://example.com/card.xml')).toBe(CardDenial.CARD_DENIAL_UNREACHABLE);
    expect(await denialOf('https://localhost/card.xml')).toBe(CardDenial.CARD_DENIAL_INVALID);
    expect(await denialOf('javascript:alert(1)')).toBe(CardDenial.CARD_DENIAL_UNREACHABLE);
    expect(await denialOf(`${apps.developerSite}/nothing.xml`)).toBe(
      CardDenial.CARD_DENIAL_UNREACHABLE,
    );
    apps.serve('/broken.xml', '<Module><ModulePrefs title="x"');
    expect(await denialOf(`${apps.developerSite}/broken.xml`)).toBe(CardDenial.CARD_DENIAL_INVALID);
    // Not OpenSocial; no canvas; a view on another site; no title.
    for (const parts of [
      { feature: 'dynamic-height' },
      { contents: '<Content type="url" view="profile" href="/p.html" />' },
      { contents: '<Content type="url" view="canvas" href="https://evil.example.com/c.html" />' },
      { contents: '<Content type="html" view="canvas"><![CDATA[<b>oi</b>]]></Content>' },
      { thumbnail: 'https://evil.example.com/logo.png' },
      { title: '' },
    ]) {
      expect(
        await denialOf(apps.card(randomUUID(), { developer: edu, ...parts })),
        JSON.stringify(parts),
      ).toBe(CardDenial.CARD_DENIAL_INVALID);
    }
    // A redirect is checked as the address typed: never to a plain site.
    apps.redirect('/away.xml', 'http://example.com/card.xml');
    expect(await denialOf(`${apps.developerSite}/away.xml`)).toBe(CardDenial.CARD_DENIAL_INVALID);
    // Only whom the card names sends it: not someone else's card, nor one that names no one.
    const ana = apps.newPerson();
    expect(await denialOf(apps.card(randomUUID(), { developer: ana }))).toBe(
      CardDenial.CARD_DENIAL_NOT_OWNER,
    );
    expect(await denialOf(apps.card(randomUUID()))).toBe(CardDenial.CARD_DENIAL_NOT_OWNER);
    const card = apps.card(randomUUID(), { developer: edu });
    expect((await register(card)).outcome?.$case).toBe('appId');
    expect(await denialOf(card)).toBe(CardDenial.CARD_DENIAL_ALREADY_REGISTERED);
  });

  test('a changed card waits for the staff while the directory keeps the approved one', async () => {
    const path = randomUUID();
    const appId = await apps.approvedApp(path, { title: 'Pipoca' });
    const { rows } = await apps.database.query('SELECT developer_id FROM apps WHERE id = $1', [
      appId,
    ]);
    const developerId = rows[0].developer_id;
    // Read again, the card must still name its developer.
    apps.card(path, { developer: apps.newPerson(), title: 'Pipoca 2' });
    expect((await apps.refreshApp({ developerId, appId })).denial).toBe(
      CardDenial.CARD_DENIAL_NOT_OWNER,
    );
    apps.card(path, { developer: developerId, title: 'Pipoca 2' });
    expect(await apps.refreshApp({ developerId, appId })).toEqual({});
    const anyone = apps.newPerson();
    expect((await apps.getApp({ viewerId: anyone, appId })).card?.title).toBe('Pipoca');
    const waiting = (await apps.pendingApps({})).apps.find((app) => app.card?.appId === appId);
    expect(waiting?.card?.title).toBe('Pipoca 2');

    await apps.review(appId, false, 'Título confuso.');
    expect((await apps.getApp({ viewerId: anyone, appId })).card?.title).toBe('Pipoca');
    expect((await apps.getApp({ viewerId: anyone, appId })).refusal).toBe('');
    expect((await apps.getApp({ viewerId: developerId, appId })).refusal).toBe('Título confuso.');

    // The staff opened the card, then the developer sent it again: they must look again.
    await apps.refreshApp({ developerId, appId });
    const opened = (await apps.pendingApps({})).apps.find((app) => app.card?.appId === appId);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await apps.refreshApp({ developerId, appId });
    expect(
      await apps.reviewApp({
        appId,
        approved: true,
        refusal: '',
        staffId: STAFF_ID,
        sentAt: opened?.sentAt ?? 0,
      }),
    ).toEqual({ outcome: ReviewOutcome.REVIEW_OUTCOME_CHANGED });
    await apps.review(appId, true);
    expect((await apps.getApp({ viewerId: anyone, appId })).card?.title).toBe('Pipoca 2');
    // Busca keeps the newest copy: each one told has a higher version, and so do the rows.
    const versions = (await apps.announced()).flatMap((told) =>
      'value' in told && told.$case === 'listed' && told.value.appId === appId
        ? [told.value.version]
        : [],
    );
    expect(versions).toHaveLength(2);
    expect(versions[1]).toBeGreaterThan(versions[0] ?? Number.POSITIVE_INFINITY);
    let listed: AppListed | undefined;
    for (let after = ''; !listed; ) {
      const page = await apps.listApprovedApps({ after });
      listed = page.apps.find((app) => app.appId === appId);
      if (!page.next) break;
      after = page.next;
    }
    expect(listed).toMatchObject({ title: 'Pipoca 2', version: versions[1] });
    // Someone else's app is not theirs to refresh.
    expect(await apps.refreshApp({ developerId: anyone, appId })).toEqual({
      denial: CardDenial.CARD_DENIAL_UNREACHABLE,
    });
  });
});

describe('adding apps', () => {
  test('25 at most, even sent all at once', async () => {
    const ana = apps.newPerson();
    const appIds = await Promise.all(
      Array.from({ length: MAX_APPS + 3 }, () => apps.approvedApp()),
    );
    const answers = await Promise.all(appIds.map((appId) => apps.add(ana, appId)));
    expect(answers.filter((answer) => !answer.denial)).toHaveLength(MAX_APPS);
    expect(
      answers.filter((answer) => answer.denial === AddDenial.ADD_DENIAL_TOO_MANY),
    ).toHaveLength(3);
    const { apps: mine } = await apps.listAdded({ ownerId: ana, viewerId: ana });
    expect(mine).toHaveLength(MAX_APPS);
    expect(mine.map((app) => app.addition?.position)).toEqual(
      Array.from({ length: MAX_APPS }, (_, index) => index + 1),
    );
  });

  test('the order is changed only with every app, each once', async () => {
    const ana = apps.newPerson();
    const [a, b, c] = await Promise.all([
      apps.approvedApp(),
      apps.approvedApp(),
      apps.approvedApp(),
    ]);
    for (const appId of [a, b, c]) await apps.add(ana, String(appId));
    const order = async () =>
      (await apps.listAdded({ ownerId: ana, viewerId: ana })).apps.map((app) => app.card?.appId);
    await apps.arrangeApps({ userId: ana, appIds: [String(c), String(a)] });
    await apps.arrangeApps({ userId: ana, appIds: [String(c), String(c), String(a)] });
    expect(await order()).toEqual([a, b, c]);
    await apps.arrangeApps({ userId: ana, appIds: [String(c), String(a), String(b)] });
    expect(await order()).toEqual([c, a, b]);
  });

  test('others see only the apps on the profile, and nothing if the owner ignores them', async () => {
    const ana = apps.newPerson();
    const bia = apps.newPerson();
    const shown = await apps.approvedApp();
    const hidden = await apps.approvedApp();
    await apps.add(ana, shown);
    await apps.add(ana, hidden, false);
    const seen = async () =>
      (await apps.listAdded({ ownerId: ana, viewerId: bia })).apps.map((app) => app.card?.appId);
    expect(await seen()).toEqual([shown]);
    await apps.setAppSettings({ userId: ana, appId: shown, onProfile: false, postsUpdates: true });
    expect(await seen()).toEqual([]);
    await apps.setAppSettings({ userId: ana, appId: shown, onProfile: true, postsUpdates: true });
    apps.ignore(ana, bia);
    expect(await seen()).toEqual([]);
  });

  test('removing an app takes the person’s data, rating and updates with it', async () => {
    const ana = apps.newPerson();
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    await apps.updateAppData({ token, viewerId: ana, key: 'filmes', value: 'Tropa de Elite' });
    await apps.rateApp({ userId: ana, appId, stars: 5, comment: 'Ótimo' });
    await apps.announced();

    // Notificações hears of it, to take back the updates the app posted; once, however often.
    await apps.removeApp({ userId: ana, appId });
    await apps.removeApp({ userId: ana, appId });
    expect(await apps.announced()).toEqual([
      { key: appId, $case: 'removed', value: { userId: ana, appId } },
    ]);
    await apps.add(ana, appId);
    const fresh = await apps.tokenOf(ana, ana, appId);
    const { people } = await apps.getAppData({
      token: fresh,
      viewerId: ana,
      group: Group.GROUP_VIEWER,
      keys: [],
    });
    expect(people).toEqual([{ userId: ana, values: {} }]);
    expect((await apps.getApp({ viewerId: ana, appId })).ownReview).toBeUndefined();
  });
});

describe('ratings and the directory', () => {
  test('only who has the app rates it, once; counted every hour', async () => {
    const appId = await apps.approvedApp();
    const [ana, bia, caio] = [apps.newPerson(), apps.newPerson(), apps.newPerson()];
    expect(await apps.rateApp({ userId: ana, appId, stars: 5, comment: '' })).toEqual({
      denial: RateDenial.RATE_DENIAL_NOT_ADDED,
    });
    for (const person of [ana, bia, caio]) await apps.add(person, appId);
    await apps.rateApp({ userId: ana, appId, stars: 1, comment: 'Ruim' });
    await apps.rateApp({ userId: ana, appId, stars: 5, comment: 'Mudei de ideia' });
    await apps.rateApp({ userId: bia, appId, stars: 4, comment: '' });
    await apps.count();
    const page = await apps.getApp({ viewerId: caio, appId });
    expect(page.card).toMatchObject({ users: 3, ratings: 2, rating: 45 });
    expect(page.reviews.map((review) => review.comment)).toEqual(['Mudei de ideia']);
  });

  test('"mais popular" goes by people, and friends’ apps leave out the viewer’s own', async () => {
    const [few, many] = [await apps.approvedApp(), await apps.approvedApp()];
    const viewer = apps.newPerson();
    const friends = [apps.newPerson(), apps.newPerson(), apps.newPerson()];
    for (const friend of friends) {
      apps.befriend(viewer, friend);
      await apps.add(friend, many);
    }
    await apps.add(friends[0] ?? '', few);
    await apps.count();
    const directory = await apps.directory({ viewerId: viewer, page: 0 });
    // Every page of "mais popular", as "próxima >" goes through them.
    const order: string[] = [];
    for (let page = 0, more = true; more; page++) {
      const found = await apps.directory({ viewerId: viewer, page });
      order.push(...found.popular.map((card) => card.appId));
      more = found.hasNext;
    }
    expect(new Set(order).size).toBe(order.length);
    expect(order.indexOf(many)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(many)).toBeLessThan(order.indexOf(few));
    expect(directory.fromFriends.map((card) => card.appId).slice(0, 2)).toEqual([many, few]);
    await apps.add(viewer, many);
    const after = await apps.directory({ viewerId: viewer, page: 0 });
    expect(after.fromFriends.map((card) => card.appId)).not.toContain(many);
  });

  test('the cards of a search come in its order, without what left the directory', async () => {
    const [first, second, gone] = [
      await apps.approvedApp(),
      await apps.approvedApp(),
      await apps.approvedApp(),
    ];
    await apps.takeDownApp({ appId: gone });
    const someone = apps.newPerson();
    const pending = await apps.registerApp({
      developerId: someone,
      cardUrl: apps.card(randomUUID(), { developer: someone }),
    });
    const { cards } = await apps.getCards({
      appIds: [second, gone, String(pending.outcome?.value), first, randomUUID()],
    });
    expect(cards.map((card) => card.appId)).toEqual([second, first]);
  });
});

describe('opening an app', () => {
  test('its own address, with a token and Orkult’s origin after "#"', async () => {
    const ana = apps.newPerson();
    const path = randomUUID();
    const appId = await apps.approvedApp(path);
    await apps.add(ana, appId);
    const { opened } = await apps.openApp({
      viewerId: ana,
      ownerId: ana,
      appId,
      view: View.VIEW_PROFILE,
    });
    const url = new URL(opened?.frameUrl ?? '');
    expect(`${url.origin}${url.pathname}`).toBe(`${apps.developerSite}/${path}/profile.html`);
    expect(opened?.origin).toBe(apps.developerSite);
    const hash = new URLSearchParams(url.hash.slice(1));
    expect(hash.get('parent')).toBe(SITE);
    expect(hash.get('token')).toBe(opened?.token);
  });

  test('someone else’s app only from their profile, and never for whom they ignore', async () => {
    const [ana, bia] = [apps.newPerson(), apps.newPerson()];
    const appId = await apps.approvedApp();
    const open = (view = View.VIEW_PROFILE) =>
      apps.openApp({ viewerId: bia, ownerId: ana, appId, view });
    expect((await open()).opened).toBeUndefined();
    await apps.add(ana, appId, false);
    expect((await open()).opened).toBeUndefined();
    await apps.setAppSettings({ userId: ana, appId, onProfile: true, postsUpdates: false });
    expect((await open()).opened).toBeDefined();
    expect((await open(View.VIEW_CANVAS)).opened).toBeDefined();
    apps.ignore(ana, bia);
    expect((await open()).opened).toBeUndefined();
  });

  test('an app without a profile view opens only on its whole page', async () => {
    const ana = apps.newPerson();
    const path = randomUUID();
    const appId = await apps.approvedApp(path, {
      contents: `<Content type="url" view="canvas" href="/${path}/c.html" />`,
    });
    await apps.add(ana, appId);
    const open = (view: View) => apps.openApp({ viewerId: ana, ownerId: ana, appId, view });
    expect((await open(View.VIEW_PROFILE)).opened).toBeUndefined();
    expect((await open(View.VIEW_CANVAS)).opened).toBeDefined();
  });
});

describe('the token', () => {
  test('a forged, foreign, other person’s or expired token does nothing', async () => {
    const [ana, bia] = [apps.newPerson(), apps.newPerson()];
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    const fetch = (given: string, viewerId = ana) =>
      apps.fetchPeople({ token: given, viewerId, group: Group.GROUP_VIEWER });

    expect((await fetch(token)).people).toHaveLength(1);
    // From the app's own server, the token alone.
    expect((await fetch(token, '')).people).toHaveLength(1);
    const [body, signature] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(String(body), 'base64url').toString()),
        viewerId: bia,
      }),
    ).toString('base64url');
    expect(await codeOf(fetch(`${forged}.${signature}`, bia))).toBe(status.UNAUTHENTICATED);
    expect(await codeOf(fetch(token, bia))).toBe(status.UNAUTHENTICATED);
    expect(await codeOf(fetch('nada'))).toBe(status.UNAUTHENTICATED);

    const tokens = apps.service.get(Tokens);
    const old = tokens.make(
      { appId, ownerId: ana, viewerId: ana, view: View.VIEW_CANVAS },
      Date.now() - 61 * 60 * 1000,
    );
    expect(await codeOf(fetch(old))).toBe(status.UNAUTHENTICATED);
  });

  test('stops working when the owner removes the app', async () => {
    const ana = apps.newPerson();
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    await apps.removeApp({ userId: ana, appId });
    expect(
      await codeOf(apps.fetchPeople({ token, viewerId: ana, group: Group.GROUP_VIEWER })),
    ).toBe(status.PERMISSION_DENIED);
  });

  test('a visitor’s stops working once the owner hides the app or ignores them', async () => {
    const [ana, bia, caio] = [apps.newPerson(), apps.newPerson(), apps.newPerson()];
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const [forBia, forCaio] = [
      await apps.tokenOf(bia, ana, appId),
      await apps.tokenOf(caio, ana, appId),
    ];
    const fetch = (token: string, viewerId: string) =>
      apps.fetchPeople({ token, viewerId, group: Group.GROUP_VIEWER });
    expect((await fetch(forBia, bia)).people).toHaveLength(1);
    apps.ignore(ana, bia);
    expect(await codeOf(fetch(forBia, bia))).toBe(status.PERMISSION_DENIED);
    expect((await fetch(forCaio, caio)).people).toHaveLength(1);
    await apps.setAppSettings({ userId: ana, appId, onProfile: false, postsUpdates: true });
    expect(await codeOf(fetch(forCaio, caio))).toBe(status.PERMISSION_DENIED);
  });
});

describe('what an app reads', () => {
  test('names and photos only, no unsafe photo, and who has the app', async () => {
    const [ana, bia, caio] = [apps.newPerson(), apps.newPerson(), apps.newPerson()];
    apps.befriend(ana, bia);
    apps.befriend(ana, caio);
    apps.markUnsafe(caio);
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    await apps.add(bia, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    const { people } = await apps.fetchPeople({
      token,
      viewerId: ana,
      group: Group.GROUP_VIEWER_FRIENDS,
    });
    expect(people.sort((a, b) => a.userId.localeCompare(b.userId))).toEqual([
      {
        userId: bia,
        name: `Pessoa ${bia}`,
        photoUrl: `${SITE}/photos/${bia}/small.jpg`,
        profileUrl: `${SITE}/profile?uid=${bia}`,
        hasApp: true,
      },
      {
        userId: caio,
        name: `Pessoa ${caio}`,
        photoUrl: '',
        profileUrl: `${SITE}/profile?uid=${caio}`,
        hasApp: false,
      },
    ]);
  });

  test('a visitor’s friends and the owner’s are each their own', async () => {
    const [ana, bia, caio, dani] = [
      apps.newPerson(),
      apps.newPerson(),
      apps.newPerson(),
      apps.newPerson(),
    ];
    apps.befriend(ana, caio);
    apps.befriend(bia, dani);
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(bia, ana, appId, View.VIEW_PROFILE);
    const ids = async (group: Group) =>
      (await apps.fetchPeople({ token, viewerId: bia, group })).people.map((p) => p.userId);
    expect(await ids(Group.GROUP_OWNER)).toEqual([ana]);
    expect(await ids(Group.GROUP_VIEWER)).toEqual([bia]);
    expect(await ids(Group.GROUP_OWNER_FRIENDS)).toEqual([caio]);
    // Bia never added it: her friends are not the app's to read, until she does.
    expect(await ids(Group.GROUP_VIEWER_FRIENDS)).toEqual([]);
    await apps.add(bia, appId);
    expect(await ids(Group.GROUP_VIEWER_FRIENDS)).toEqual([dani]);
  });
});

describe('the data an app keeps', () => {
  test('only the viewer’s own, only with the app, read by anyone the app shows', async () => {
    const [ana, bia] = [apps.newPerson(), apps.newPerson()];
    apps.befriend(ana, bia);
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const visit = await apps.tokenOf(bia, ana, appId, View.VIEW_PROFILE);
    expect(
      await apps.updateAppData({ token: visit, viewerId: bia, key: 'nota', value: '5' }),
    ).toEqual({ denial: DataDenial.DATA_DENIAL_NOT_ADDED });

    const own = await apps.tokenOf(ana, ana, appId);
    await apps.updateAppData({ token: own, viewerId: ana, key: 'filme', value: 'Cidade de Deus' });
    await apps.updateAppData({ token: own, viewerId: ana, key: 'nota', value: '5' });
    const { people } = await apps.getAppData({
      token: visit,
      viewerId: bia,
      group: Group.GROUP_OWNER,
      keys: ['filme'],
    });
    expect(people).toEqual([{ userId: ana, values: { filme: 'Cidade de Deus' } }]);
    // A friend without the app has nothing there.
    const { people: friends } = await apps.getAppData({
      token: own,
      viewerId: ana,
      group: Group.GROUP_VIEWER_FRIENDS,
      keys: [],
    });
    expect(friends).toEqual([]);
    await apps.updateAppData({ token: own, viewerId: ana, key: 'nota', value: '' });
    const after = await apps.getAppData({
      token: own,
      viewerId: ana,
      group: Group.GROUP_VIEWER,
      keys: [],
    });
    expect(after.people[0]?.values).toEqual({ filme: 'Cidade de Deus' });
  });

  test('10 KB in all, even written at once', async () => {
    const ana = apps.newPerson();
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    const third = 'x'.repeat(Math.floor(MAX_APP_DATA_BYTES / 3));
    const answers = await Promise.all(
      ['a', 'b', 'c', 'd'].map((key) =>
        apps.updateAppData({ token, viewerId: ana, key, value: third }),
      ),
    );
    expect(answers.filter((answer) => !answer.denial)).toHaveLength(2);
    expect(
      answers.filter((answer) => answer.denial === DataDenial.DATA_DENIAL_TOO_BIG),
    ).toHaveLength(2);
    expect(
      await codeOf(apps.updateAppData({ token, viewerId: ana, key: 'não vale', value: '1' })),
    ).toBe(status.INVALID_ARGUMENT);
  });
});

describe('updates to friends', () => {
  test('three an app a day, only the owner’s own use, only when allowed', async () => {
    const [ana, bia] = [apps.newPerson(), apps.newPerson()];
    const appId = await apps.approvedApp(randomUUID(), { title: 'Xis ou Bola' });
    await apps.add(ana, appId);
    await apps.announced();
    const own = await apps.tokenOf(ana, ana, appId);
    const post = (token: string, viewerId = ana) =>
      apps.postActivity({ token, viewerId, title: 'ganhou uma partida' });

    const answers = await Promise.all(
      Array.from({ length: ACTIVITIES_PER_DAY + 2 }, () => post(own)),
    );
    expect(answers.filter((answer) => !answer.denial)).toHaveLength(ACTIVITIES_PER_DAY);
    expect(
      answers.filter((a) => a.denial === ActivityDenial.ACTIVITY_DENIAL_TOO_MANY),
    ).toHaveLength(2);
    const announced = await apps.announced();
    expect(announced).toHaveLength(ACTIVITIES_PER_DAY);
    expect(announced[0]).toEqual({
      key: appId,
      $case: 'activity',
      value: { userId: ana, appId, appTitle: 'Xis ou Bola', title: 'ganhou uma partida' },
    });

    const visit = await apps.tokenOf(bia, ana, appId, View.VIEW_PROFILE);
    expect((await post(visit, bia)).denial).toBe(ActivityDenial.ACTIVITY_DENIAL_NOT_OWNER);
    const other = await apps.approvedApp();
    await apps.add(ana, other, true, false);
    expect((await post(await apps.tokenOf(ana, ana, other))).denial).toBe(
      ActivityDenial.ACTIVITY_DENIAL_TURNED_OFF,
    );
  });
});

describe('an app not approved yet', () => {
  test('its developer uses it alone: it posts no update and sends no message', async () => {
    const [edu, ana] = [apps.newPerson(), apps.newPerson()];
    apps.befriend(edu, ana);
    const made = await apps.registerApp({
      developerId: edu,
      cardUrl: apps.card(randomUUID(), { developer: edu }),
    });
    if (made.outcome?.$case !== 'appId') throw new Error('not registered');
    const appId = made.outcome.value;
    await apps.add(edu, appId);
    const token = await apps.tokenOf(edu, edu, appId);
    await apps.announced();

    expect((await apps.postActivity({ token, viewerId: edu, title: 'testando' })).denial).toBe(
      ActivityDenial.ACTIVITY_DENIAL_NOT_APPROVED,
    );
    const message = { token, viewerId: edu, recipientIds: [ana], title: 'oi', body: 'teste' };
    expect((await apps.sendAppMessage({ ...message, sendKey: randomUUID() })).denial).toBe(
      MessageDenial.MESSAGE_DENIAL_NOT_APPROVED,
    );
    expect(await apps.announced()).toEqual([]);
    // Nobody else adds it.
    expect((await apps.add(ana, appId)).denial).toBe(AddDenial.ADD_DENIAL_NO_SUCH_APP);
  });
});

describe('messages of apps', () => {
  test('to friends only, ten a day with every app, and a second try goes once', async () => {
    const ana = apps.newPerson();
    const friends = Array.from({ length: APP_MESSAGES_PER_DAY + 1 }, () => apps.newPerson());
    for (const friend of friends) apps.befriend(ana, friend);
    const stranger = apps.newPerson();
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    const send = (recipientIds: string[], sendKey = randomUUID()) =>
      apps.sendAppMessage({
        token,
        viewerId: ana,
        recipientIds,
        title: 'Um mimo pra você',
        body: 'Te mandei um café!',
        sendKey,
      });

    expect((await send([stranger])).denial).toBe(MessageDenial.MESSAGE_DENIAL_NOT_FRIENDS);
    expect(
      await codeOf(
        apps.sendAppMessage({
          token,
          viewerId: '',
          recipientIds: [friends[0] ?? ''],
          title: 'x',
          body: 'y',
          sendKey: randomUUID(),
        }),
      ),
    ).toBe(status.INVALID_ARGUMENT);

    const first = friends.slice(0, 6);
    const key = randomUUID();
    expect(await send(first, key)).toEqual({});
    expect(await send(first, key)).toEqual({});
    expect(apps.sent.filter((message) => message.senderId === ana)).toHaveLength(6);
    // The same key with others is no second try: they count.
    expect((await send(friends.slice(6, 11), key)).denial).toBe(
      MessageDenial.MESSAGE_DENIAL_TOO_MANY,
    );
    // Two sendings at once take turns: only one of them fits.
    const together = await Promise.all([send(friends.slice(6, 10)), send(friends.slice(6, 10))]);
    expect(together.filter((answer) => answer.denial)).toHaveLength(1);
    expect(apps.sent.filter((message) => message.senderId === ana)).toHaveLength(10);
    expect(apps.sent.at(-1)).toMatchObject({
      subject: 'Um mimo pra você',
      body: 'Te mandei um café!',
    });
  });

  test('when Mensagens holds the hour, the page is told to wait', async () => {
    const [ana, bia] = [apps.newPerson(), apps.newPerson()];
    apps.befriend(ana, bia);
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    apps.mensagensWaits(true);
    try {
      const answer = await apps.sendAppMessage({
        token,
        viewerId: ana,
        recipientIds: [bia],
        title: 'Oi',
        body: 'Oi',
        sendKey: randomUUID(),
      });
      expect(answer.denial).toBe(MessageDenial.MESSAGE_DENIAL_WAIT);
    } finally {
      apps.mensagensWaits(false);
    }
  });
});

describe('the REST API of an app’s own server', () => {
  test('the same as the page, with the token alone', async () => {
    const [ana, bia] = [apps.newPerson(), apps.newPerson()];
    apps.befriend(ana, bia);
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    const call = (path: string, body?: unknown, bearer = token) =>
      fetch(`${apps.restApi}/opensocial/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization: `Bearer ${bearer}` },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }).then(async (response) => ({
        status: response.status,
        body: (await response.json()) as Record<string, unknown>,
      }));

    expect(await call('people/@viewer/@self')).toMatchObject({
      status: 200,
      body: { entry: [{ userId: ana, name: `Pessoa ${ana}` }] },
    });
    // The app's server checks the token is its own by the address of its card.
    expect(await call('app')).toEqual({
      status: 200,
      body: { entry: { appId, cardUrl: expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+\//) } },
    });
    const friends = (await call('people/@viewer/@friends')).body.entry as { userId: string }[];
    expect(friends.map((person) => person.userId)).toEqual([bia]);
    expect(await call('appdata/@viewer/@self', { key: 'vitorias', value: '3' })).toEqual({
      status: 200,
      body: {},
    });
    expect(await call('appdata/@viewer/@self?fields=vitorias')).toEqual({
      status: 200,
      body: { entry: { [ana]: { vitorias: '3' } } },
    });
    expect(await call('activities/@viewer/@self', { title: 'ganhou de Bia' })).toEqual({
      status: 200,
      body: {},
    });
    expect(await call('appdata/@viewer/@self', { key: 'x', value: 'y'.repeat(20_000) })).toEqual({
      status: 413,
      body: { error: 'tooBig' },
    });
    expect((await call('appdata/@viewer/@self', 'não é json')).status).toBe(400);
    expect((await call('appdata/@owner/@self', { key: 'k', value: 'v' })).status).toBe(404);
    expect((await call('people/@viewer/@self', undefined, 'nada')).status).toBe(401);
    expect((await call('nada/@viewer/@self')).status).toBe(404);
    const anonymous = await fetch(`${apps.restApi}/opensocial/people/@viewer/@self`);
    expect(anonymous.status).toBe(401);

    await apps.removeApp({ userId: ana, appId });
    expect(await call('people/@viewer/@self')).toEqual({ status: 403, body: { error: 'appGone' } });
  });
});

describe('the staff and leaving', () => {
  test('nobody of the staff decides about an app of their own', async () => {
    const appId = await apps.approvedApp();
    const { card } = await apps.getApp({ viewerId: apps.newPerson(), appId });
    const staffId = card?.developerId ?? '';
    await apps.database.query(`UPDATE apps SET state = 'pending' WHERE id = $1`, [appId]);
    const sentAt =
      (await apps.pendingApps({})).apps.find((app) => app.card?.appId === appId)?.sentAt ?? 0;

    const own = { appId, staffId, approved: true, refusal: '', sentAt };
    expect(await apps.reviewApp(own)).toEqual({ outcome: ReviewOutcome.REVIEW_OUTCOME_OWN_APP });
  });

  test('an app in the directory is reported with a copy of its card, never by its developer', async () => {
    const ana = apps.newPerson();
    const appId = await apps.approvedApp(randomUUID(), { title: 'Ganhe Seguidores' });
    const { card } = await apps.getApp({ viewerId: ana, appId });
    const developerId = card?.developerId ?? '';
    await apps.reports();

    const report = { appId, reason: Reason.REASON_SPAM, details: 'pede a senha' };
    expect(await apps.reportApp({ reporterId: ana, ...report })).toEqual({ reported: true });
    expect(await apps.reportApp({ reporterId: developerId, ...report })).toEqual({
      reported: false,
    });
    expect(await apps.reportApp({ reporterId: ana, ...report, appId: randomUUID() })).toEqual({
      reported: false,
    });
    // A reason a form of apps does not offer.
    await expect(
      apps.reportApp({ reporterId: ana, ...report, reason: Reason.REASON_FAKE }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });

    const [sent, ...more] = await apps.reports();
    expect(more).toEqual([]);
    expect(sent).toMatchObject({
      content: { kind: ContentKind.CONTENT_KIND_APP, id: appId, authorId: developerId },
      reporterId: ana,
      reason: Reason.REASON_SPAM,
      details: 'pede a senha',
      evidence: { title: 'Ganhe Seguidores' },
    });
    expect(sent?.evidence?.text).toContain('Cartão: ');
  });

  test('an app the staff removed after a report goes off the air', async () => {
    const ana = apps.newPerson();
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    await apps.removedByStaff(appId);
    await vi.waitFor(
      async () => expect((await apps.getApp({ viewerId: ana, appId })).card).toBeUndefined(),
      20_000,
    );
    expect((await apps.listAdded({ ownerId: ana, viewerId: ana })).apps).toEqual([]);
  });

  test('an app taken down leaves the directory, and everyone’s data goes', async () => {
    const [ana, bia] = [apps.newPerson(), apps.newPerson()];
    const appId = await apps.approvedApp();
    for (const person of [ana, bia]) {
      await apps.add(person, appId);
      const token = await apps.tokenOf(person, person, appId);
      await apps.updateAppData({ token, viewerId: person, key: 'k', value: 'v' });
    }
    await apps.rateApp({ userId: ana, appId, stars: 3, comment: 'ok' });
    await apps.announced();
    await apps.takeDownApp({ appId });
    expect(await apps.announced()).toEqual([{ key: appId, $case: 'unlisted', value: { appId } }]);
    expect((await apps.getApp({ viewerId: ana, appId })).card).toBeUndefined();
    expect((await apps.listAdded({ ownerId: ana, viewerId: ana })).apps).toEqual([]);
    const { rows } = await apps.database.query(
      `SELECT (SELECT count(*) FROM additions WHERE app_id = $1)::int AS additions,
         (SELECT count(*) FROM reviews WHERE app_id = $1)::int AS reviews`,
      [appId],
    );
    expect(rows[0]).toEqual({ additions: 0, reviews: 0 });
    const { client } = apps.service.get(Cassandra);
    const left = await client.execute(
      'SELECT * FROM app_data WHERE app_id = ? AND user_id = ?',
      [appId, ana],
      { prepare: true },
    );
    expect(left.rowLength).toBe(0);
  });

  test('what the app writes or adds while it is taken down is never left behind', async () => {
    const [ana, bia] = [apps.newPerson(), apps.newPerson()];
    const appId = await apps.approvedApp();
    await apps.add(ana, appId);
    const token = await apps.tokenOf(ana, ana, appId);
    await Promise.all([
      apps.takeDownApp({ appId }),
      ...Array.from({ length: 5 }, (_, at) =>
        apps.updateAppData({ token, viewerId: ana, key: `k${at}`, value: 'v' }).catch(() => ({})),
      ),
      apps.add(bia, appId),
    ]);
    await apps.takeDownApp({ appId });
    const { rows } = await apps.database.query(
      'SELECT count(*)::int AS additions FROM additions WHERE app_id = $1',
      [appId],
    );
    expect(rows[0]).toEqual({ additions: 0 });
    const { client } = apps.service.get(Cassandra);
    const left = await client.execute(
      'SELECT * FROM app_data WHERE app_id = ? AND user_id = ?',
      [appId, ana],
      { prepare: true },
    );
    expect(left.rowLength).toBe(0);
  });

  test('leaving erases the person here, and the apps they made go off the air', async () => {
    const [edu, ana] = [apps.newPerson(), apps.newPerson()];
    const made = await apps.registerApp({
      developerId: edu,
      cardUrl: apps.card(randomUUID(), { developer: edu }),
    });
    const madeId = String(made.outcome?.value);
    await apps.review(madeId, true);
    await apps.add(ana, madeId);
    const other = await apps.approvedApp();
    await apps.add(edu, other);
    const token = await apps.tokenOf(edu, edu, other);
    await apps.updateAppData({ token, viewerId: edu, key: 'k', value: 'v' });
    await apps.rateApp({ userId: edu, appId: other, stars: 2, comment: 'hm' });
    apps.erasures();

    await apps.deleteAccount(edu);
    await vi.waitFor(
      () => expect(apps.erasures()).toEqual([{ userId: edu, service: 'apps' }]),
      30_000,
    );
    expect((await apps.getApp({ viewerId: ana, appId: madeId })).card).toBeUndefined();
    expect((await apps.listAdded({ ownerId: ana, viewerId: ana })).apps).toEqual([]);
    const { rows } = await apps.database.query(
      `SELECT (SELECT count(*) FROM additions WHERE user_id = $1)::int AS additions,
         (SELECT count(*) FROM reviews WHERE user_id = $1)::int AS reviews`,
      [edu],
    );
    expect(rows[0]).toEqual({ additions: 0, reviews: 0 });
    const kept = await apps.database.query(
      'SELECT developer_id, author, description, state FROM apps WHERE id = $1',
      [madeId],
    );
    expect(kept.rows[0]).toEqual({
      developer_id: null,
      author: '',
      description: '',
      state: 'taken_down',
    });
    // A late request from them changes nothing.
    expect(await apps.add(edu, other)).toEqual({});
    expect((await apps.listAdded({ ownerId: edu, viewerId: edu })).apps).toEqual([]);
    expect(
      (
        await apps.registerApp({
          developerId: edu,
          cardUrl: apps.card(randomUUID(), { developer: edu }),
        })
      ).outcome,
    ).toEqual({ $case: 'denial', value: CardDenial.CARD_DENIAL_TOO_MANY });
  });
});
