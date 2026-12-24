import { createServer, type Server } from 'node:http';
import { Relation } from '@orkult/contracts/friends';
import { FEED_TRIES_PER_DAY, MAX_FEEDS } from '@orkult/contracts/people-rules';
import { Audience, FeedDenial } from '@orkult/contracts/profiles';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { FeedFetcher } from '../src/feeds/feed-fetcher.js';
import { FeedProblem } from '../src/feeds/feed-problem.js';
import { FeedsReader } from '../src/feeds/feeds.reader.js';
import { newPerson as makePerson } from './support/people.js';
import { FEEDS_TEST_PORT, startProfiles, type TestProfiles } from './support/profiles.js';

let testProfiles: TestProfiles;
let server: Server;
let site: string;
/** What the test site answers, by path. */
const pages = new Map<
  string,
  { status?: number; type?: string; body: string; location?: string }
>();
let visits = 0;

beforeAll(async () => {
  server = createServer((request, response) => {
    visits++;
    const page = pages.get(request.url ?? '') ?? { status: 404, body: 'not here' };
    response.writeHead(page.status ?? 200, {
      'content-type': page.type ?? 'application/rss+xml; charset=utf-8',
      ...(page.location ? { location: page.location } : {}),
    });
    response.end(page.body);
  });
  await new Promise<void>((resolve) => server.listen(FEEDS_TEST_PORT, '127.0.0.1', resolve));
  site = `http://127.0.0.1:${FEEDS_TEST_PORT}`;
  testProfiles = await startProfiles();
}, 180_000);

afterAll(async () => {
  await testProfiles.stop();
  server.close();
});

const newPerson = () => makePerson(testProfiles);
let served = 0;

function rss(title: string, items: { title: string; guid?: string; date?: string }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
  <title>${title}</title>
  <atom:link href="${site}/self" rel="self" />
  <link>https://blog.example.com/</link>
  ${items
    .map(
      (
        item,
      ) => `<item><title>${item.title}</title><link>https://blog.example.com/${encodeURIComponent(item.title)}</link>
      ${item.guid ? `<guid>${item.guid}</guid>` : ''}${item.date ? `<pubDate>${item.date}</pubDate>` : ''}</item>`,
    )
    .join('\n')}
</channel></rss>`;
}

/** A new address on the test site that answers with this body. */
function serve(body: string, extra: { status?: number; type?: string; location?: string } = {}) {
  const path = `/feed-${++served}`;
  pages.set(path, { body, ...extra });
  return `${site}${path}`;
}

async function add(userId: string, url: string) {
  const { outcome } = await testProfiles.addFeed({ userId, url });
  return outcome;
}

describe('adding a feed', () => {
  test('reads RSS right away: the title shows on the profile, the items on the feed page', async () => {
    const owner = await newPerson();
    const url = serve(
      rss('Ben &amp; the &lt;b&gt;Saturday&lt;/b&gt; team', [
        { title: 'Old game', date: 'Sat, 06 Dec 2008 10:00:00 GMT' },
        { title: 'New game', date: 'Sat, 13 Dec 2008 10:00:00 GMT' },
      ]),
    );
    const outcome = await add(owner, url);
    expect(outcome?.$case).toBe('added');
    if (outcome?.$case !== 'added') return;
    expect(outcome.value.title).toBe('Ben & the Saturday team');
    expect(outcome.value.site).toBe('https://blog.example.com/');

    const { profile } = await testProfiles.getProfile({ ownerId: owner, viewerId: owner });
    expect(profile?.feeds.map(({ title }) => title)).toEqual(['Ben & the Saturday team']);
    expect(profile?.ownFeedsAudience).toBe(Audience.AUDIENCE_FRIENDS);

    const page = await testProfiles.getFeedItems({
      ownerId: owner,
      viewerId: owner,
      feedId: outcome.value.id,
    });
    expect(page.items.map(({ title }) => title)).toEqual(['New game', 'Old game']);
    expect(page.items[0]?.link).toBe('https://blog.example.com/New%20game');
    expect(page.items[0]?.publishedAt?.toISOString()).toBe('2008-12-13T10:00:00.000Z');
  });

  test('whoever does not see the whole profile reads no feed of it', async () => {
    const [owner, stranger] = [await newPerson(), await newPerson()];
    const outcome = await add(owner, serve(rss('Open', [{ title: 'One' }])));
    if (outcome?.$case !== 'added') throw new Error('not added');
    await testProfiles.setFeedsAudience({ userId: owner, audience: Audience.AUDIENCE_EVERYONE });
    const seen = async () =>
      (
        await testProfiles.getFeedItems({
          ownerId: owner,
          viewerId: stranger,
          feedId: outcome.value.id,
        })
      ).items.length;
    expect(await seen()).toBe(1);
    await testProfiles.updatePage({ userId: owner, audience: Audience.AUDIENCE_FRIENDS });
    expect(await seen()).toBe(0);
  });

  test('reads Atom, and keeps only http links', async () => {
    const owner = await newPerson();
    const url = serve(
      `<feed xmlns="http://www.w3.org/2005/Atom"><title type="html">Grace's photos</title>
        <link rel="self" href="${site}/x"/><link href="https://photos.example.com/"/>
        <entry><id>tag:1</id><title>Beach</title><link href="javascript:alert(1)"/>
          <updated>2008-11-01T12:00:00Z</updated></entry>
      </feed>`,
      { type: 'application/atom+xml' },
    );
    const outcome = await add(owner, url);
    if (outcome?.$case !== 'added') throw new Error(`not added: ${JSON.stringify(outcome)}`);
    expect(outcome.value).toMatchObject({
      title: "Grace's photos",
      site: 'https://photos.example.com/',
    });
    const { items } = await testProfiles.getFeedItems({
      ownerId: owner,
      viewerId: owner,
      feedId: outcome.value.id,
    });
    expect(items).toEqual([
      { title: 'Beach', link: '', publishedAt: new Date('2008-11-01T12:00:00Z') },
    ]);
  });

  test('tells each error of the Help apart', async () => {
    const owner = await newPerson();
    const denial = async (url: string) => {
      const outcome = await add(owner, url);
      return outcome?.$case === 'denial' ? outcome.value : outcome?.$case;
    };
    expect(await denial('not an address')).toBe(FeedDenial.FEED_DENIAL_INVALID_URL);
    expect(await denial('ftp://example.com/feed')).toBe(FeedDenial.FEED_DENIAL_INVALID_URL);
    expect(await denial('http://10.0.0.1/feed')).toBe(FeedDenial.FEED_DENIAL_INVALID_URL);
    expect(await denial('http://user:secret@example.com/feed')).toBe(
      FeedDenial.FEED_DENIAL_INVALID_URL,
    );
    expect(await denial(serve('<html><body>a page</body></html>', { type: 'text/html' }))).toBe(
      FeedDenial.FEED_DENIAL_NO_CONTENT,
    );
    expect(await denial(serve('gone', { status: 500 }))).toBe(FeedDenial.FEED_DENIAL_UNREACHABLE);
    expect(await denial(serve(`<rss>${'x'.repeat(1024 * 1024)}</rss>`))).toBe(
      FeedDenial.FEED_DENIAL_UNREACHABLE,
    );
  });

  test('follows a redirect, but never to an address inside', async () => {
    const owner = await newPerson();
    const target = serve(rss('Moved', [{ title: 'Here' }]));
    const moved = await add(owner, serve('', { status: 301, location: target }));
    expect(moved?.$case).toBe('added');

    const inside = serve('', { status: 302, location: 'http://169.254.169.254/latest/meta-data' });
    expect(await add(owner, inside)).toEqual({
      $case: 'denial',
      value: FeedDenial.FEED_DENIAL_INVALID_URL,
    });
  });

  test('keeps to five feeds, each once, even when added all at once', async () => {
    const owner = await newPerson();
    const urls = Array.from({ length: MAX_FEEDS + 3 }, (_, index) =>
      serve(rss(`Feed ${index}`, [{ title: `Item ${index}` }])),
    );
    const outcomes = await Promise.all(urls.map((url) => add(owner, url)));
    expect(outcomes.filter((outcome) => outcome?.$case === 'added')).toHaveLength(MAX_FEEDS);
    expect(outcomes.filter((outcome) => outcome?.$case === 'denial')).toEqual(
      Array(3).fill({ $case: 'denial', value: FeedDenial.FEED_DENIAL_TOO_MANY }),
    );

    const again = await newPerson();
    const twice = await Promise.all([add(again, urls[0] ?? ''), add(again, urls[0] ?? '')]);
    expect(twice.map((outcome) => outcome?.$case).sort()).toEqual(['added', 'denial']);
  });

  test('a full list or a repeated address costs no visit; the tries of a day run out', async () => {
    const owner = await newPerson();
    const url = serve(rss('Once', [{ title: 'Item' }]));
    await add(owner, url);
    const before = visits;
    expect(await add(owner, url)).toEqual({
      $case: 'denial',
      value: FeedDenial.FEED_DENIAL_ALREADY_ADDED,
    });
    expect(visits).toBe(before);

    const broken = serve('nope', { status: 404 });
    for (let tried = 1; tried < FEED_TRIES_PER_DAY; tried++) await add(owner, broken);
    expect(await add(owner, broken)).toEqual({
      $case: 'denial',
      value: FeedDenial.FEED_DENIAL_TOO_MANY_TRIES,
    });
  });
});

describe('who sees the feeds', () => {
  test('friends by default; friends of friends or everyone when the owner chooses', async () => {
    const [owner, viewer] = await Promise.all([newPerson(), newPerson()]);
    const added = await add(owner, serve(rss('Private', [{ title: 'Secret' }])));
    if (added?.$case !== 'added') throw new Error('not added');
    const seen = async () => {
      const { profile } = await testProfiles.getProfile({ ownerId: owner, viewerId: viewer });
      const page = await testProfiles.getFeedItems({
        ownerId: owner,
        viewerId: viewer,
        feedId: added.value.id,
      });
      return [profile?.feeds.length, page.items.length, profile?.ownFeedsAudience];
    };

    testProfiles.relationIs(Relation.RELATION_FRIEND_OF_FRIEND);
    expect(await seen()).toEqual([0, 0, undefined]);
    testProfiles.relationIs(Relation.RELATION_FRIEND);
    expect(await seen()).toEqual([1, 1, undefined]);

    await testProfiles.setFeedsAudience({
      userId: owner,
      audience: Audience.AUDIENCE_FRIENDS_OF_FRIENDS,
    });
    testProfiles.relationIs(Relation.RELATION_FRIEND_OF_FRIEND);
    expect(await seen()).toEqual([1, 1, undefined]);
    testProfiles.relationIs(Relation.RELATION_NONE);
    expect(await seen()).toEqual([0, 0, undefined]);

    await testProfiles.setFeedsAudience({ userId: owner, audience: Audience.AUDIENCE_EVERYONE });
    expect(await seen()).toEqual([1, 1, undefined]);
    const { profile } = await testProfiles.getProfile({ ownerId: owner });
    expect(profile?.feeds).toHaveLength(1);
  });

  test('"only me" is not one of the choices', async () => {
    const owner = await newPerson();
    await expect(
      testProfiles.setFeedsAudience({ userId: owner, audience: Audience.AUDIENCE_ONLY_ME }),
    ).rejects.toThrow();
  });

  test('a feed of someone else cannot be read through another owner, nor removed', async () => {
    const [owner, other] = await Promise.all([newPerson(), newPerson()]);
    const added = await add(owner, serve(rss('Mine', [{ title: 'Item' }])));
    if (added?.$case !== 'added') throw new Error('not added');
    const through = await testProfiles.getFeedItems({
      ownerId: other,
      viewerId: other,
      feedId: added.value.id,
    });
    expect(through).toEqual({ items: [] });
    await testProfiles.removeFeed({ userId: other, feedId: added.value.id });
    const { profile } = await testProfiles.getProfile({ ownerId: owner, viewerId: owner });
    expect(profile?.feeds).toHaveLength(1);

    await testProfiles.removeFeed({ userId: owner, feedId: added.value.id });
    expect(
      (await testProfiles.getProfile({ ownerId: owner, viewerId: owner })).profile?.feeds,
    ).toEqual([]);
  });
});

test('a title made to be slow to read, or with a null character, stops nobody', async () => {
  const owner = await newPerson();
  const started = Date.now();
  const outcome = await add(
    owner,
    serve(`<rss version="2.0"><channel><title><![CDATA[${'<'.repeat(900_000)}]]></title>
      <item><title>Pão&#0; de <![CDATA[<b>queijo</b>]]></title><link>https://blog.example.com/1</link></item>
    </channel></rss>`),
  );
  expect(outcome?.$case).toBe('added');
  expect(Date.now() - started).toBeLessThan(5_000);
});

describe('reading again', () => {
  test('new items join, items gone from the site stay, a broken site keeps what was read', async () => {
    const owner = await newPerson();
    const path = `/daily-${++served}`;
    pages.set(path, { body: rss('Daily', [{ title: 'Monday', guid: 'mon' }]) });
    const added = await add(owner, `${site}${path}`);
    if (added?.$case !== 'added') throw new Error('not added');
    const items = async () =>
      (
        await testProfiles.getFeedItems({ ownerId: owner, viewerId: owner, feedId: added.value.id })
      ).items.map(({ title }) => title);
    const due = () =>
      testProfiles.database.query(
        "UPDATE feeds SET next_read_at = now() - interval '1 second' WHERE id = $1",
        [added.value.id],
      );
    const reader = testProfiles.service.get(FeedsReader);

    pages.set(path, {
      body: rss('Daily, renamed', [
        { title: 'Tuesday', guid: 'tue' },
        { title: 'Tuesday', guid: 'tue' },
      ]),
    });
    await due();
    await reader.readDue();
    expect((await items()).sort()).toEqual(['Monday', 'Tuesday']);
    const { profile } = await testProfiles.getProfile({ ownerId: owner, viewerId: owner });
    expect(profile?.feeds[0]?.title).toBe('Daily, renamed');

    pages.set(path, { status: 500, body: 'down' });
    await due();
    await reader.readDue();
    expect((await items()).sort()).toEqual(['Monday', 'Tuesday']);
    const wait = async () =>
      (
        await testProfiles.database.query(
          `SELECT failures, round(extract(epoch FROM next_read_at - now()) / 86400)::int AS days
           FROM feeds WHERE id = $1`,
          [added.value.id],
        )
      ).rows[0];
    expect(await wait()).toEqual({ failures: 1, days: 1 });
    // Failing again, it waits a day longer each time.
    await due();
    await reader.readDue();
    expect(await wait()).toEqual({ failures: 2, days: 2 });
  });

  test('two readers at once read each feed once', async () => {
    const owner = await newPerson();
    const path = `/once-${++served}`;
    pages.set(path, { body: rss('Once a day', [{ title: 'Item' }]) });
    await add(owner, `${site}${path}`);
    await testProfiles.database.query(
      "UPDATE feeds SET next_read_at = now() - interval '1 second' WHERE user_id = $1",
      [owner],
    );
    const before = visits;
    const reader = testProfiles.service.get(FeedsReader);
    await Promise.all([reader.readDue(), reader.readDue(), reader.readDue()]);
    expect(visits - before).toBe(1);
  });
});

describe('the address check', () => {
  test('a name that points inside is refused when the connection is made', async () => {
    const before = process.env.FEEDS_INSIDE_ADDRESSES;
    process.env.FEEDS_INSIDE_ADDRESSES = '';
    const fetcher = new FeedFetcher();
    process.env.FEEDS_INSIDE_ADDRESSES = before;
    try {
      await expect(fetcher.read(fetcher.check('http://localhost/feed'))).rejects.toEqual(
        new FeedProblem('invalid'),
      );
      expect(() => fetcher.check(`${site}/feed`)).toThrow(FeedProblem);
    } finally {
      await fetcher.onApplicationShutdown();
    }
  });

  test('an address let through opens its own port alone, and IPv6 hides no way inside', async () => {
    const fetcher = testProfiles.service.get(FeedFetcher);
    expect(fetcher.check(`${site}/feed`).href).toBe(`${site}/feed`);
    for (const inside of [
      'http://127.0.0.1:4732/',
      'http://[::127.0.0.1]/',
      'http://[2002:7f00:1::1]/',
      'http://[2001::1]/',
      'http://[64:ff9b:1::a00:1]/',
    ]) {
      expect(() => fetcher.check(inside), inside).toThrow(FeedProblem);
    }
  });
});

describe('leaving', () => {
  test('erasing the account erases the feeds, their items and the settings', async () => {
    const owner = await newPerson();
    await add(owner, serve(rss('Bye', [{ title: 'Item' }])));
    await testProfiles.setFeedsAudience({ userId: owner, audience: Audience.AUDIENCE_EVERYONE });
    await testProfiles.deleteAccount(owner);
    await expect
      .poll(
        async () =>
          (
            await testProfiles.database.query(
              `SELECT (SELECT count(*) FROM feeds WHERE user_id = $1)
                    + (SELECT count(*) FROM feed_settings WHERE user_id = $1)
                    + (SELECT count(*) FROM feed_tries WHERE user_id = $1) AS left`,
              [owner],
            )
          ).rows[0].left,
        { timeout: 20_000 },
      )
      .toBe('0');
    // A late tab of the erased account leaves nothing behind either.
    await expect(
      testProfiles.setFeedsAudience({ userId: owner, audience: Audience.AUDIENCE_FRIENDS }),
    ).rejects.toThrow();
    const { rowCount } = await testProfiles.database.query(
      'SELECT FROM feed_settings WHERE user_id = $1',
      [owner],
    );
    expect(rowCount).toBe(0);
  });
});
