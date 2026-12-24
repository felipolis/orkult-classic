import { expect, test } from '@playwright/test';
import { awake } from '../support/awake.ts';
import { befriend, newMember, secondPerson } from '../support/member.ts';

test.use({ locale: 'pt-BR' });

test('asking among friends: a friend is told, answers, and is thanked', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const bia = await secondPerson(browser, 'Bia');
  await befriend(bia.page, page, ana.uid, 'Bia');

  // Her menu has it from the start; Ana's, seen by Bia, only once Ana asks something.
  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await expect(bia.page.getByRole('link', { name: 'depoimentos' }).first()).toBeVisible();
  await expect(bia.page.getByRole('link', { name: 'pergunte aos amigos' })).toBeHidden();
  await bia.page.goto('/home');

  await page.getByRole('link', { name: 'pergunte aos amigos' }).click();
  await awake(page.getByLabel('O que você quer saber?'));
  await page.getByLabel('O que você quer saber?').fill('Onde tem uma pizza boa?');
  await page.getByRole('button', { name: 'comida' }).click();
  await expect(page.getByLabel('marcador:')).toHaveValue('comida');
  await page.getByRole('button', { name: 'perguntar', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Sua pergunta foi enviada');
  await expect(page.getByLabel('O que você quer saber?')).toHaveValue('');
  await expect(page.getByText('avisados: Bia Example')).toBeVisible();

  // Her home page tells by itself.
  await bia.page.getByRole('link', { name: 'Você tem 1 pergunta de amigo' }).click();
  await awake(bia.page.getByRole('button', { name: 'responder', exact: true }));
  await bia.page.getByRole('button', { name: 'responder', exact: true }).click();
  await bia.page.getByLabel('Sua resposta para Ana:').fill('Na [b]Cantina[/b]!');
  await bia.page.getByRole('main').getByRole('button', { name: 'enviar' }).click();
  await expect(bia.page.getByText('Perguntas dos amigos')).toBeHidden();

  // Ana's open page shows it by itself too.
  await expect(page.getByText('Na Cantina!')).toBeVisible();
  await page.getByRole('button', { name: 'obrigado!' }).click();
  await expect(page.getByText('você agradeceu')).toBeVisible();

  await bia.page.goto(`/profile?uid=${ana.uid}`);
  await bia.page.getByRole('link', { name: 'pergunte aos amigos' }).click();
  await expect(bia.page.getByText('Ana agradeceu')).toBeVisible();
  await expect(bia.page.getByText('avisados:')).toBeHidden();

  await page.getByRole('button', { name: 'remover' }).first().click();
  await expect(page.getByText('Você ainda não perguntou nada.')).toBeVisible();
});

test('a question to chosen friends is seen by them alone, and may be left unanswered', async ({
  page,
  browser,
}) => {
  const ana = await newMember(page, 'Ana');
  const [bia, caio] = await Promise.all([
    secondPerson(browser, 'Bia'),
    secondPerson(browser, 'Caio'),
  ]);
  await befriend(bia.page, page, ana.uid, 'Bia');
  await befriend(caio.page, page, ana.uid, 'Caio');

  await page.goto('/questions');
  await awake(page.getByLabel('O que você quer saber?'));
  await page.getByLabel('O que você quer saber?').fill('Festa surpresa para o Caio?');
  await page.getByLabel('perguntar a amigos escolhidos').check();
  await page.getByRole('button', { name: 'perguntar', exact: true }).click();
  await expect(page.getByText('Escolha pelo menos um amigo.')).toBeVisible();
  // What was typed and chosen is still there: it must not go to every friend now.
  await expect(page.getByLabel('perguntar a amigos escolhidos')).toBeChecked();
  await expect(page.getByLabel('O que você quer saber?')).toHaveValue(
    'Festa surpresa para o Caio?',
  );
  await page.getByLabel('Bia Example').check();
  await page.getByRole('button', { name: 'perguntar', exact: true }).click();
  await expect(page.getByText('avisados: Bia Example')).toBeVisible();

  await caio.page.goto(`/questions?uid=${ana.uid}`);
  await expect(caio.page.getByText('Ana ainda não perguntou nada.')).toBeVisible();

  await bia.page.goto('/questions');
  await expect(bia.page.getByText('Festa surpresa para o Caio?')).toBeVisible();
  await bia.page.getByRole('button', { name: 'não responder' }).click();
  await expect(bia.page.getByText('Festa surpresa para o Caio?')).toBeHidden();
});
