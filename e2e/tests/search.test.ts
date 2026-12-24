import { expect, type Page, test } from '@playwright/test';
import { asEnvoyAt, SITE_WITHOUT_SEARCH } from '../playwright.config.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

/** A word nobody else in the index has, made of letters only, as a name must be. */
function uniqueWord(): string {
  const letters = (Date.now() * 1000 + Math.floor(Math.random() * 1000))
    .toString(26)
    .replace(/./g, (digit) => String.fromCharCode(97 + Number.parseInt(digit, 26)));
  return `Zq${letters}`;
}

/** Busca learns of a change a moment later, through the events: searches until it shows. */
async function searchUntil(page: Page, address: string, shown: () => Promise<void>) {
  await expect(async () => {
    await page.goto(address);
    await shown();
  }).toPass({ timeout: 30_000 });
}

test('a friend found by name, a community and its topic, each in its tab', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const word = uniqueWord();
  const ana = await newMember(page, word);
  const bia = await secondPerson(browser, 'Bia');
  await befriend(page, bia.page, bia.uid, word);

  // Ana makes a community with a topic, both with the same unusual word.
  await page.goto('/communities');
  await page.getByRole('link', { name: 'criar comunidade' }).click();
  await page.getByLabel('nome', { exact: true }).fill(`Clube ${word}`);
  await page.getByLabel('categoria').selectOption({ label: 'Comidas, bebidas e vinhos' });
  await page.getByLabel('descrição').fill('Para quem não vive sem.');
  await page.getByRole('radio', { name: /^pública/ }).check();
  await page.getByRole('button', { name: 'criar comunidade' }).click();
  await page.getByRole('link', { name: 'criar tópico' }).click();
  await page.getByLabel('título').fill(`Receita ${word}`);
  await page.getByLabel('mensagem').fill('Com polvilho azedo.');
  await page.getByRole('button', { name: 'criar tópico' }).click();
  await expect(page.getByText('Com polvilho azedo.')).toBeVisible();

  // Bia, from the box at the top, finds Ana first, as her friend.
  await bia.page.goto('/home');
  await bia.page.getByRole('searchbox', { name: 'pesquisa do orkult' }).fill(word.toLowerCase());
  await bia.page.getByRole('button', { name: 'pesquisar' }).first().click();
  await expect(
    bia.page.getByRole('heading', { name: `Resultados de pesquisa para ${word.toLowerCase()}` }),
  ).toBeVisible();
  const results = bia.page.getByRole('main').getByRole('listitem');
  await searchUntil(bia.page, bia.page.url(), async () => {
    await expect(results.first()).toContainText(`${word} Example`, { timeout: 1000 });
    await expect(results.first()).toContainText('amigo(a)');
    await expect(results).toHaveCount(3, { timeout: 1000 });
  });

  // Each tab keeps only its kind.
  await bia.page.getByRole('link', { name: 'comunidades', exact: true }).first().click();
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText(`Clube ${word}`);
  await expect(results.first()).toContainText('Comidas, bebidas e vinhos');
  await bia.page.getByRole('link', { name: 'tópicos', exact: true }).first().click();
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText(`Receita ${word}`);
  await expect(results.first()).toContainText('Com polvilho azedo.');
  await results
    .first()
    .getByRole('link', { name: `Receita ${word}` })
    .click();
  await expect(bia.page.getByText('Com polvilho azedo.')).toBeVisible();

  // And from the people tab, to Ana's profile.
  await bia.page.goto(`/search?q=${word.toLowerCase()}&tab=people`);
  await results
    .first()
    .getByRole('link', { name: `${word} Example` })
    .first()
    .click();
  await expect(bia.page).toHaveURL(`/profile?uid=${ana.uid}`);
});

test('a filter narrows the people, and a misspelling is offered its fix', async ({ page }) => {
  test.setTimeout(90_000);
  const word = uniqueWord();
  await newMember(page, word);
  const address = `/search?q=${word.toLowerCase()}&tab=people`;
  const results = page.getByRole('main').getByRole('listitem');
  await searchUntil(page, address, () =>
    expect(results.first()).toContainText(`${word} Example`, { timeout: 1000 }),
  );

  // Only women: she stays. Only men: nobody.
  await page.getByText('refinar os resultados').click();
  await page.getByLabel('sexo').selectOption({ label: 'feminino' });
  await page.getByRole('button', { name: 'pesquisar' }).last().click();
  await expect(results.first()).toContainText(`${word} Example`);
  await page.getByLabel('sexo').selectOption({ label: 'masculino' });
  await page.getByRole('button', { name: 'pesquisar' }).last().click();
  await expect(
    page.getByText(`Nenhum resultado encontrado para ${word.toLowerCase()}.`),
  ).toBeVisible();

  // An address past the last page leads back to it.
  await page.goto(`${address}&page=5`);
  await page.getByRole('link', { name: 'última página' }).click();
  await expect(results.first()).toContainText(`${word} Example`);

  // One letter off: "você quis dizer".
  const typo = `${word.toLowerCase().slice(0, -1)}x`;
  await page.goto(`/search?q=${typo}`);
  await page.getByRole('link', { name: word.toLowerCase(), exact: true }).click();
  await expect(results.first()).toContainText(`${word} Example`);
});

test.describe('at a copy of the site', () => {
  test.use(asEnvoyAt(SITE_WITHOUT_SEARCH));

  test('with Busca out of reach, only the search says sorry', async ({ page }) => {
    await newMember(page);
    await page.goto(`${SITE_WITHOUT_SEARCH}/search?q=pao`);
    await expect(page.getByText('A pesquisa está fora do ar no momento.')).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Pesquisar novamente:' })).toHaveValue('pao');

    await page.goto(`${SITE_WITHOUT_SEARCH}/home`);
    await expect(page.getByRole('searchbox', { name: 'pesquisa do orkult' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ana Example' }).first()).toBeVisible();
  });
});
