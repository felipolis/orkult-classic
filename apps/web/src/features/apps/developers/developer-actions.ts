'use server';

import { CardDenial } from '@orkult/contracts/apps';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { apps } from '@/server/apps.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { developersLink } from '../links.ts';

// The developer is always whoever is signed in. Apps reads the card on the developer's site.

/** What the page says when a card could not be taken, by the name in its address. */
const PROBLEMS: Record<CardDenial, string> = {
  [CardDenial.CARD_DENIAL_UNSPECIFIED]: 'unreachable',
  [CardDenial.CARD_DENIAL_UNREACHABLE]: 'unreachable',
  [CardDenial.CARD_DENIAL_INVALID]: 'invalid',
  [CardDenial.CARD_DENIAL_NOT_OWNER]: 'notOwner',
  [CardDenial.CARD_DENIAL_ALREADY_REGISTERED]: 'already',
  [CardDenial.CARD_DENIAL_TOO_MANY]: 'tooMany',
  [CardDenial.CARD_DENIAL_TAKEN_DOWN]: 'takenDown',
  [CardDenial.UNRECOGNIZED]: 'unreachable',
};

/** "enviar aplicativo": the address of its card; it waits for the staff, seen only by its developer. */
export async function registerApp(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const cardUrl = read(form, 'card').trim().slice(0, 2_000);
  if (!cardUrl) redirect(developersLink('noCard'));
  const { outcome } = await apps().registerApp({ developerId: account.userId, cardUrl });
  redirect(developersLink(outcome?.$case === 'denial' ? PROBLEMS[outcome.value] : 'sent'));
}

/** "ler o cartão de novo": after the developer changed it on their site. */
export async function refreshApp(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const answer = await unlessInvalid(
    apps().refreshApp({ developerId: account.userId, appId: read(form, 'id') }),
    { denial: CardDenial.CARD_DENIAL_UNREACHABLE },
  );
  redirect(developersLink(answer.denial === undefined ? 'refreshed' : PROBLEMS[answer.denial]));
}
