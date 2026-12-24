import { status } from '@grpc/grpc-js';
import { Closeness, type Result, type SearchRequest, Tab } from '@orkult/contracts/search';
import { LAST_PAGE, MOST_RESULTS } from '@orkult/contracts/search-rules';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { startSearch, type TestSearch } from './support/search.js';

let testSearch: TestSearch;
const viewer = '1';

beforeAll(async () => {
  testSearch = await startSearch();
}, 240_000);

afterAll(async () => {
  await testSearch?.stop();
});

/** Each test searches words of its own, so what others indexed never gets in the way. */
async function search(query: string, changes: Partial<SearchRequest> = {}) {
  return testSearch.search({
    viewerId: viewer,
    query,
    tab: Tab.TAB_ALL,
    page: 1,
    filters: {},
    hideUnsafe: false,
    ...changes,
  });
}

function idsOf(results: Result[]): string[] {
  return results.map(({ result }) => {
    switch (result?.$case) {
      case 'person':
        return result.value.userId;
      case 'community':
        return result.value.communityId;
      case 'topic':
        return result.value.topicId;
      default:
        return '';
    }
  });
}

describe('people', () => {
  test('found by first and last name, with or without accents', async () => {
    const joao = await testSearch.profile({ firstName: 'João', lastName: 'Brandão' });
    for (const words of ['joão brandão', 'JOAO brandao', 'Brandao']) {
      const { results } = await search(words, { tab: Tab.TAB_PEOPLE });
      expect(idsOf(results)).toEqual([joao.userId]);
    }
    expect((await search('João Pereira', { tab: Tab.TAB_PEOPLE })).results).toEqual([]);
  });

  test('friends first, then friends of friends, then who lives nearby, then the others', async () => {
    const me = await testSearch.profile({
      firstName: 'Viewer',
      lastName: 'Quist',
      city: 'Recife',
      state: 'PE',
      country: 'BR',
    });
    const [far, near, theirs, mine] = [
      await testSearch.profile({ firstName: 'Iris', lastName: 'Quillon', country: 'PT' }),
      await testSearch.profile({
        firstName: 'Iris',
        lastName: 'Quillon',
        city: 'recife',
        state: 'PE',
        country: 'BR',
      }),
      await testSearch.profile({ firstName: 'Iris', lastName: 'Quillon' }),
      await testSearch.profile({ firstName: 'Iris', lastName: 'Quillon' }),
    ];
    testSearch.befriend(me.userId, [mine?.userId as string], [theirs?.userId as string]);

    const { results } = await search('iris quillon', { viewerId: me.userId, tab: Tab.TAB_PEOPLE });
    expect(idsOf(results)).toEqual([mine, theirs, near, far].map((one) => one?.userId));
    expect(
      results.map(({ result }) => (result?.$case === 'person' ? result.value.closeness : 0)),
    ).toEqual([
      Closeness.CLOSENESS_FRIEND,
      Closeness.CLOSENESS_FRIEND_OF_FRIEND,
      Closeness.CLOSENESS_NONE,
      Closeness.CLOSENESS_NONE,
    ]);
    expect(results[2]?.result).toMatchObject({
      value: { city: 'recife', state: 'PE', country: 'BR' },
    });
  });

  test('Amigos down: the same people, only without friends first', async () => {
    const me = testSearch.newId();
    const [other, friend] = [
      await testSearch.profile({ firstName: 'Odile', lastName: 'Varnum' }),
      await testSearch.profile({ firstName: 'Odile', lastName: 'Varnum' }),
    ];
    testSearch.befriend(me, [friend?.userId as string]);
    testSearch.friendsAreDown(true);
    try {
      const { results } = await search('odile varnum', { viewerId: me, tab: Tab.TAB_PEOPLE });
      expect(idsOf(results).toSorted()).toEqual([other?.userId, friend?.userId].toSorted());
    } finally {
      testSearch.friendsAreDown(false);
    }
  });

  test('filters by what everyone sees: an age needs the year of birth shown', async () => {
    const thisYear = new Date().getUTCFullYear();
    const young = await testSearch.profile({
      firstName: 'Fenna',
      lastName: 'Ashgrove',
      birthYear: thisYear - 22,
      gender: 'female',
      languages: ['en-US'],
    });
    const older = await testSearch.profile({
      firstName: 'Fenna',
      lastName: 'Ashgrove',
      birthYear: thisYear - 40,
      gender: 'female',
      relationship: 'married',
    });
    const hidden = await testSearch.profile({
      firstName: 'Fenna',
      lastName: 'Ashgrove',
      gender: 'male',
      country: 'US',
    });
    const people = (filters: SearchRequest['filters']) =>
      search('fenna ashgrove', { tab: Tab.TAB_PEOPLE, filters }).then(({ results }) =>
        idsOf(results).toSorted(),
      );

    expect(await people({ minAge: 18, maxAge: 30 })).toEqual([young.userId]);
    expect(await people({ minAge: 30 })).toEqual([older.userId]);
    expect(await people({ gender: 'male' })).toEqual([hidden.userId]);
    expect(await people({ relationship: 'married' })).toEqual([older.userId]);
    expect(await people({ language: 'en-US' })).toEqual([young.userId]);
    expect(await people({ country: 'US' })).toEqual([hidden.userId]);
  });

  test('a newer copy is never undone by an older one arriving late', async () => {
    const first = await testSearch.profile({ firstName: 'Corwin', lastName: 'Hale' });
    const renamed = await testSearch.profile({
      userId: first.userId,
      firstName: 'Corwin',
      lastName: 'Blackwood',
    });
    await testSearch.lateProfile(first);
    await testSearch.profile({ firstName: 'Corwin', lastName: 'Marker' });
    expect(idsOf((await search('corwin hale')).results)).toEqual([]);
    expect(idsOf((await search('corwin blackwood')).results)).toEqual([renamed.userId]);
  });

  test('what someone stops showing to everyone stops finding them', async () => {
    const shown = await testSearch.profile({
      firstName: 'Wendeline',
      lastName: 'Ashgrove',
      country: 'PT',
      birthYear: 1980,
      relationship: 'single',
    });
    const filters = { country: 'PT', minAge: 30, relationship: 'single' };
    expect(idsOf((await search('wendeline ashgrove', { filters })).results)).toEqual([
      shown.userId,
    ]);

    // Told again whole, now with those for friends only.
    await testSearch.profile({
      userId: shown.userId,
      firstName: 'Wendeline',
      lastName: 'Ashgrove',
    });
    for (const [name, value] of Object.entries(filters)) {
      const found = await search('wendeline ashgrove', { filters: { [name]: value } });
      expect(found.results).toEqual([]);
    }
    expect((await search('wendeline ashgrove')).countries).not.toContain('PT');
  });

  test('who left is found no more, even by a copy of their profile arriving after', async () => {
    const gone = await testSearch.profile({ firstName: 'Thessaly', lastName: 'Rook' });
    await testSearch.deleteAccount(gone.userId);
    await testSearch.lateProfile(gone);
    await testSearch.profile({ firstName: 'Thessaly', lastName: 'Marker' });
    expect((await search('thessaly rook')).results).toEqual([]);
    expect((await search('thessaly rook')).suggestion).toBeUndefined();
  });
});

describe('communities and topics', () => {
  test('by name or description; more members a little ahead', async () => {
    const few = await testSearch.community({ name: 'Amo bolo de fubá', memberCount: 3 });
    const many = await testSearch.community({ name: 'Amo bolo de fubá', memberCount: 20_000 });
    const described = await testSearch.community({
      name: 'Doces',
      description: 'Bolos de fubá da vovó',
    });
    const { results } = await search('bolo fuba', { tab: Tab.TAB_COMMUNITIES });
    expect(idsOf(results)).toEqual([many.communityId, few.communityId, described.communityId]);
    expect(results[0]?.result).toMatchObject({
      value: { category: 'food_drink_wine', country: 'BR', excerpt: 'Para quem não vive sem.' },
    });
  });

  test('a category leaves people and topics out; a filter of people, communities', async () => {
    const sports = await testSearch.community({
      name: 'Remo no Guaíba',
      category: 'recreation_sports',
    });
    await testSearch.community({ name: 'Remo no Guaíba' });
    const person = await testSearch.profile({ firstName: 'Remo', lastName: 'Guaíba' });
    await testSearch.topic(sports.communityId, { title: 'Remo no Guaíba amanhã' });

    const byCategory = await search('remo guaiba', { filters: { category: 'recreation_sports' } });
    expect(idsOf(byCategory.results)).toEqual([sports.communityId]);
    const byGender = await search('remo guaiba', { filters: { gender: 'female' } });
    expect(idsOf(byGender.results)).toEqual([person.userId]);
  });

  test('topics of communities for members only are never found, nor suggested', async () => {
    const open = await testSearch.community({ name: 'Mergulho' });
    const closed = await testSearch.community({ name: 'Mergulho' });
    const shown = await testSearch.topic(open.communityId, { title: 'Naufrágio do Pirapama' });
    await testSearch.topic(closed.communityId, { title: 'Naufrágio secreto', shown: false });
    const { results } = await search('naufragio', { tab: Tab.TAB_TOPICS });
    expect(idsOf(results)).toEqual([shown.topicId]);
    expect(results[0]?.result).toMatchObject({
      value: { communityId: open.communityId, title: 'Naufrágio do Pirapama', postCount: 1 },
    });
    expect((await search('naufragio secretp', { tab: Tab.TAB_TOPICS })).suggestion).toBeUndefined();
  });

  test('a topic told hidden goes out, and a copy told before it never brings it back', async () => {
    const community = await testSearch.community({ name: 'Arvorismo' });
    const shown = await testSearch.topic(community.communityId, { title: 'Tirolesa em Brotas' });
    const hidden = await testSearch.topic(community.communityId, { ...shown, shown: false });
    await testSearch.lateTopic(shown);
    // Told after the late copy, on the same key: once it is in, so is the copy before it.
    await testSearch.topic(community.communityId, { title: 'Marker' });
    expect((await search('tirolesa brotas', { tab: Tab.TAB_TOPICS })).results).toEqual([]);

    await testSearch.topic(community.communityId, { ...hidden, shown: true });
    expect(idsOf((await search('tirolesa brotas', { tab: Tab.TAB_TOPICS })).results)).toEqual([
      shown.topicId,
    ]);
  });

  test('inside a community: only its topics, those of members only too, for whoever reads them', async () => {
    const closed = await testSearch.community({ name: 'Mergulho fechado' });
    const other = await testSearch.community({ name: 'Mergulho aberto' });
    const [member, outsider] = [testSearch.newId(), testSearch.newId()];
    testSearch.mayRead(closed.communityId, member);
    const inside = await testSearch.topic(closed.communityId, {
      title: 'Escafandro antigo',
      shown: false,
    });
    await testSearch.topic(other.communityId, { title: 'Escafandro novo' });
    const searchIn = (viewerId: string) =>
      testSearch.search({
        viewerId,
        query: 'escafandro',
        tab: Tab.TAB_TOPICS,
        page: 1,
        filters: {},
        hideUnsafe: false,
        communityId: closed.communityId,
      });
    expect(idsOf((await searchIn(member)).results)).toEqual([inside.topicId]);
    expect(await searchIn(outsider)).toMatchObject({ results: [], total: 0 });
    await testSearch.topicGone(inside);
    expect((await searchIn(member)).total).toBe(0);
  });

  test('a topic or community that went is found no more', async () => {
    const community = await testSearch.community({ name: 'Origami tsuru' });
    const topic = await testSearch.topic(community.communityId, { title: 'Origami tsuru gigante' });
    await testSearch.topicGone(topic);
    await testSearch.communityGone(community.communityId);
    expect((await search('origami tsuru')).results).toEqual([]);
  });
});

describe('the safety filter', () => {
  test('with it on, what the staff marked unsafe is left out: people, communities, topics', async () => {
    const person = await testSearch.profile({
      firstName: 'Zebulon',
      lastName: 'Proibido',
      unsafe: true,
    });
    const community = await testSearch.community({ name: 'Zebulon proibido', unsafe: true });
    const topic = await testSearch.topic(community.communityId, {
      title: 'Zebulon proibido',
      unsafe: true,
    });
    const safe = await testSearch.community({ name: 'Zebulon permitido' });

    const all = await search('zebulon');
    expect(new Set(idsOf(all.results))).toEqual(
      new Set([person.userId, community.communityId, topic.topicId, safe.communityId]),
    );
    const filtered = await search('zebulon', { hideUnsafe: true });
    expect(idsOf(filtered.results)).toEqual([safe.communityId]);
  });
});

describe('all the results', () => {
  test('communities first, then people, then topics, twelve a page', async () => {
    const people = [];
    for (let index = 0; index < 5; index += 1) {
      people.push(await testSearch.profile({ firstName: 'Zephyrine', lastName: 'Kettle' }));
    }
    const communities = [];
    for (let index = 0; index < 10; index += 1) {
      communities.push(
        await testSearch.community({ name: 'Zephyrine Kettle', description: `n ${index}` }),
      );
    }
    const topic = await testSearch.topic(communities[0]?.communityId as string, {
      title: 'Zephyrine Kettle',
    });

    const first = await search('zephyrine kettle');
    expect(first).toMatchObject({ total: 16, more: false });
    expect(first.results.map(({ result }) => result?.$case)).toEqual([
      ...Array(10).fill('community'),
      'person',
      'person',
    ]);
    const second = await search('zephyrine kettle', { page: 2 });
    expect(second.results.map(({ result }) => result?.$case)).toEqual([
      'person',
      'person',
      'person',
      'topic',
    ]);
    const all = [...idsOf(first.results), ...idsOf(second.results)];
    expect(new Set(all).size).toBe(16);
    expect(all.at(-1)).toBe(topic.topicId);
    expect(first.countries).toEqual(['BR']);
    expect(first.languages).toEqual(['pt-BR']);
  });

  test('people first when a friend is among them', async () => {
    const me = testSearch.newId();
    const friend = await testSearch.profile({ firstName: 'Quillon', lastName: 'Dray' });
    await testSearch.community({ name: 'Quillon Dray' });
    testSearch.befriend(me, [friend.userId]);
    const { results } = await search('quillon dray', { viewerId: me });
    expect(results.map(({ result }) => result?.$case)).toEqual(['person', 'community']);
  });

  test('"você quis dizer" when little is found', async () => {
    await testSearch.community({ name: 'Paçoca caseira' });
    const { results, suggestion } = await search('pacoca caseirx');
    expect(results).toEqual([]);
    expect(suggestion).toBe('pacoca caseira');
  });

  test('a name only one person has, one letter off, and not what was typed back', async () => {
    await testSearch.community({ name: 'Pão de queijo mineiro' });
    await testSearch.profile({ firstName: 'Quillonmere', lastName: 'Fask' });
    expect((await search('quillonmerx')).suggestion).toBe('quillonmere');
    expect((await search('pao de queijo')).suggestion).toBeUndefined();
  });
});

describe('"pesquisar aplicativos"', () => {
  const appsFound = async (query: string, page = 1) => testSearch.searchApps({ query, page });

  test('by title, author or words of the description, the title first', async () => {
    const byTitle = await testSearch.app({
      title: 'Quintal Mágico',
      description: 'Plante e colha.',
    });
    const byText = await testSearch.app({
      title: 'Horta',
      description: 'Seu quintal magico, com amigos.',
    });
    const byAuthor = await testSearch.app({ title: 'Regador', author: 'Quintal Mágico Ltda.' });
    expect((await appsFound('quintal magico')).appIds).toEqual([
      byTitle.appId,
      byAuthor.appId,
      byText.appId,
    ]);
    // The description is read as words: "plantes" finds "Plante".
    expect((await appsFound('plantes')).appIds).toEqual([byTitle.appId]);
    // Apps are never in "pesquisa do orkut".
    expect((await search('quintal magico')).total).toBe(0);
  });

  test('ten a page, counted', async () => {
    const all = [];
    for (let made = 0; made < 12; made++) all.push(await testSearch.app({ title: 'Xadrez Veloz' }));
    const first = await appsFound('xadrez veloz');
    const second = await appsFound('xadrez veloz', 2);
    expect(first.total).toBe(12);
    expect(first.appIds).toHaveLength(10);
    expect([...first.appIds, ...second.appIds].toSorted()).toEqual(
      all.map(({ appId }) => appId).toSorted(),
    );
  });

  test('changed, gone, and an old copy arriving late changes nothing', async () => {
    const app = await testSearch.app({ title: 'Bichinho Virtual' });
    const renamed = await testSearch.app({ appId: app.appId, title: 'Mascote Virtual' });
    await testSearch.appsSay(app.appId, { $case: 'listed', value: app });
    const gone = await testSearch.app({ title: 'Mascote Virtual' });
    await testSearch.appGone(gone.appId);
    await testSearch.refresh();
    expect((await appsFound('bichinho virtual')).appIds).toEqual([]);
    expect((await appsFound('mascote virtual')).appIds).toEqual([renamed.appId]);
  });

  test('built again from the directory, a page at a time', async () => {
    const kept = [
      await testSearch.app({ title: 'Caça-Palavras' }),
      await testSearch.app({ title: 'Caça-Palavras' }),
      await testSearch.app({ title: 'Caça-Palavras' }),
    ];
    expect(await testSearch.rebuild('apps')).toBe('built');
    await testSearch.refresh();
    expect((await appsFound('caça-palavras')).appIds.toSorted()).toEqual(
      kept.map(({ appId }) => appId).toSorted(),
    );
  });

  test('refuses an empty search, or a page past the thousandth result', async () => {
    const refused = (query: string, page: number) =>
      appsFound(query, page).then(
        () => 'answered',
        (error: { code: number }) => error.code,
      );
    expect(await refused('  ', 1)).toBe(status.INVALID_ARGUMENT);
    expect(await refused('x', MOST_RESULTS / 10 + 1)).toBe(status.INVALID_ARGUMENT);
    expect(await refused('x', MOST_RESULTS / 10)).toBe('answered');
  });
});

describe('the indexes', () => {
  test('built twice at once, by two Buscas: one builds, the other leaves it', async () => {
    const kept = await testSearch.profile({ firstName: 'Isembard', lastName: 'Quarrie' });
    const outcomes = await Promise.all([
      testSearch.rebuild('people'),
      testSearch.rebuild('people'),
    ]);
    expect(outcomes.toSorted()).toEqual(['built', 'busy']);
    await testSearch.refresh();
    expect(idsOf((await search('isembard quarrie')).results)).toEqual([kept.userId]);
    expect(await testSearch.rebuild('people')).toBe('built');
  });

  test('built again while Perfil still has someone who left: they stay gone', async () => {
    const gone = await testSearch.profile({ firstName: 'Odalric', lastName: 'Penhallow' });
    await testSearch.deleteAccount(gone.userId, { erasedByPerfil: false });
    await testSearch.rebuild('people');
    await testSearch.refresh();
    expect((await search('odalric penhallow')).results).toEqual([]);
  });

  test('built again from the rows of their owners, keeping what changed meanwhile', async () => {
    const kept = await testSearch.profile({ firstName: 'Ysolde', lastName: 'Merrow' });
    await testSearch.rebuild('people');
    await testSearch.refresh();
    expect(idsOf((await search('ysolde merrow')).results)).toEqual([kept.userId]);
    const { body } = await testSearch.client.cat.indices({
      index: 'people-*',
      format: 'json',
      h: ['index'],
    });
    expect(body).toHaveLength(1);

    // The first change after it finds the old index gone, and goes to the new one.
    const after = await testSearch.profile({ firstName: 'Ysolde', lastName: 'Merrow' });
    expect(idsOf((await search('ysolde merrow')).results).toSorted()).toEqual(
      [kept.userId, after.userId].toSorted(),
    );
  });

  test('refuses what the page could never send', async () => {
    const refused = (changes: Partial<SearchRequest>) =>
      search('x', changes).then(
        () => 'answered',
        (error: { code: number }) => error.code,
      );
    expect(await refused({ query: '   ' })).toBe(status.INVALID_ARGUMENT);
    expect(await refused({ page: LAST_PAGE + 1 })).toBe(status.INVALID_ARGUMENT);
    expect(await refused({ filters: { gender: 'other' } })).toBe(status.INVALID_ARGUMENT);
    expect(await refused({ tab: Tab.TAB_UNSPECIFIED })).toBe(status.INVALID_ARGUMENT);
    expect(await refused({ filters: { minAge: 40, maxAge: 30 } })).toBe(status.INVALID_ARGUMENT);
    expect(await refused({ filters: { minAge: 30, maxAge: 30 } })).toBe('answered');
    expect(Math.ceil(MOST_RESULTS / 12)).toBe(LAST_PAGE);
  });

  test('OpenSearch down: the search fails, and answers again once it is back', async () => {
    const found = await testSearch.profile({ firstName: 'Brannoch', lastName: 'Vey' });
    testSearch.openSearch.pause();
    try {
      await expect(search('brannoch vey')).rejects.toThrow();
    } finally {
      testSearch.openSearch.resume();
    }
    expect(idsOf((await search('brannoch vey')).results)).toEqual([found.userId]);
  }, 60_000);
});
