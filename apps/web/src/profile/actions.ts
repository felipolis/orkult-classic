'use server';

import { MAX_PHOTO_BYTES } from '@orkult/contracts/people-rules';
import {
  type Audience,
  CreateProfileDenial,
  type Gender,
  type General,
  type Relationship,
  SetPhotoDenial,
  UpdateGeneralDenial,
} from '@orkult/contracts/profiles';
import { redirect } from 'next/navigation';
import { getAccount } from '../account/session.ts';
import { read } from '../forms/read.ts';
import { requirePerson } from '../people/person.ts';
import { unlessInvalid } from '../server/connect.ts';
import { profiles } from '../server/profiles.ts';

/** What the form of the general tab shows after it is sent, with what was typed. */
export type GeneralFormState = {
  error?: GeneralFormError;
  typed?: General;
  acceptsTerms?: boolean;
};
type GeneralFormError = 'tooYoung' | 'invalid' | 'terms';

export type PhotoFormState = { error?: 'tooBig' | 'notAPhoto' };

export async function createProfile(
  _: GeneralFormState,
  form: FormData,
): Promise<GeneralFormState> {
  const account = await getAccount();
  if (!account) redirect('/');
  const typed = generalOf(form);
  const acceptsTerms = form.has('terms');
  if (!acceptsTerms) return { error: 'terms', typed };

  const result = await orInvalid(typed, async () => {
    const { outcome } = await profiles().createProfile({
      userId: account.userId,
      general: typed,
      acceptsTerms,
    });
    if (outcome?.value === CreateProfileDenial.CREATE_PROFILE_DENIAL_TOO_YOUNG) {
      return { error: 'tooYoung' as const, typed, acceptsTerms };
    }
    // Made now, or already made in another tab: either way there is a profile.
    return undefined;
  });
  if (result) return result;
  redirect('/home');
}

export async function updateGeneral(
  _: GeneralFormState,
  form: FormData,
): Promise<GeneralFormState> {
  const { account } = await requirePerson();
  const typed = generalOf(form);
  const result = await orInvalid(typed, async () => {
    const { outcome } = await profiles().updateGeneral({ userId: account.userId, general: typed });
    if (outcome?.value === UpdateGeneralDenial.UPDATE_GENERAL_DENIAL_TOO_YOUNG) {
      return { error: 'tooYoung' as const, typed };
    }
    return undefined;
  });
  if (result) return result;
  redirect('/profile');
}

export async function setPhoto(_: PhotoFormState, form: FormData): Promise<PhotoFormState> {
  const { account } = await requirePerson();
  const file = form.get('photo');
  if (!(file instanceof File) || file.size === 0) return { error: 'notAPhoto' };
  if (file.size > MAX_PHOTO_BYTES) return { error: 'tooBig' };
  const image = Buffer.from(await file.arrayBuffer());
  const { outcome } = await profiles().setPhoto({ userId: account.userId, image });
  switch (outcome?.$case === 'denial' ? outcome.value : undefined) {
    case SetPhotoDenial.SET_PHOTO_DENIAL_TOO_BIG:
      return { error: 'tooBig' };
    case SetPhotoDenial.SET_PHOTO_DENIAL_NOT_A_PHOTO:
      return { error: 'notAPhoto' };
    default:
      redirect('/profile');
  }
}

export async function removePhoto(): Promise<void> {
  const { account } = await requirePerson();
  await profiles().removePhoto({ userId: account.userId });
  redirect('/profile/edit');
}

/** The general tab as typed. Perfil checks every value; numbers that are not are refused there. */
function generalOf(form: FormData): General {
  const number = (field: string) => Number(read(form, field));
  return {
    firstName: read(form, 'firstName'),
    lastName: read(form, 'lastName'),
    gender: number('gender') as Gender,
    relationship: number('relationship') as Relationship,
    relationshipAudience: number('relationshipAudience') as Audience,
    birthDay: number('birthDay'),
    birthMonth: number('birthMonth'),
    birthdayAudience: number('birthdayAudience') as Audience,
    birthYear: number('birthYear'),
    birthYearAudience: number('birthYearAudience') as Audience,
    city: read(form, 'city'),
    state: read(form, 'state'),
    country: read(form, 'country'),
    placeAudience: number('placeAudience') as Audience,
  };
}

async function orInvalid(
  typed: General,
  send: () => Promise<GeneralFormState | undefined>,
): Promise<GeneralFormState | undefined> {
  return unlessInvalid(send(), { error: 'invalid' as const, typed });
}
