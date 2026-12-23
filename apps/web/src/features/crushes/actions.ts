'use server';

import { CrushList, TeaserDenial } from '@orkult/contracts/profiles';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { listsLink } from '@/features/people/links.ts';
import { profileLink } from '@/features/people/names.ts';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { profiles } from '@/server/profiles.ts';
import { READY_TEASERS, teaserLink } from './links.ts';

// Whose lists change and who sends is always whoever is signed in, never someone the form names.

/** "adicionar a paqueras" and the rest, from a profile; "excluir", from the lists page. */
export async function setOnList(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const personId = read(form, 'uid');
  await unlessInvalid(
    profiles().setOnList({
      ownerId: account.userId,
      personId,
      list: read(form, 'list') === 'hot' ? CrushList.CRUSH_LIST_HOT : CrushList.CRUSH_LIST_CRUSHES,
      on: read(form, 'on') === 'yes',
    }),
    undefined,
  );
  const list = read(form, 'list') === 'hot' ? 'hot' : 'crushes';
  redirect(read(form, 'back') === 'lists' ? listsLink(list) : profileLink(personId));
}

export type TeaserFormState = {
  error?: 'empty' | 'tooLong' | 'tooSoon' | 'notOpen';
  choice?: string;
  typed?: string;
};

/** A denial this site does not know yet reads as the strictest one. */
const ERRORS: Partial<Record<TeaserDenial, TeaserFormState['error']>> = {
  [TeaserDenial.TEASER_DENIAL_EMPTY]: 'empty',
  [TeaserDenial.TEASER_DENIAL_TOO_LONG]: 'tooLong',
  [TeaserDenial.TEASER_DENIAL_TOO_SOON]: 'tooSoon',
  [TeaserDenial.TEASER_DENIAL_NOT_OPEN]: 'notOpen',
};

/** A ready phrase goes in the sender's language, as they saw it; or what they wrote. */
export async function sendTeaser(_: TeaserFormState, form: FormData): Promise<TeaserFormState> {
  const { account } = await requirePerson();
  const toId = read(form, 'uid');
  const choice = read(form, 'choice');
  const typed = read(form, 'text');
  const ready = READY_TEASERS.find((each) => each === choice);
  const text = ready ? (await getTranslations('Teaser'))(`ready.${ready}`) : typed;
  // A forged id is someone who cannot receive one.
  const { outcome } = await unlessInvalid(
    profiles().sendTeaser({ fromId: account.userId, toId, text }),
    { outcome: undefined },
  );
  if (!outcome) return { error: 'notOpen', choice, typed };
  if (outcome?.$case === 'denial') {
    return { error: ERRORS[outcome.value] ?? 'notOpen', choice, typed };
  }
  redirect(`${teaserLink(toId)}&sent`);
}
