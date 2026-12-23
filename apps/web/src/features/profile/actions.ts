'use server';

import { MAX_PHOTO_BYTES } from '@orkult/contracts/people-rules';
import { appBox, intoPlaces, isBox, MAX_BOXES } from '@orkult/contracts/profile-boxes';
import { fieldsOf, keysOf, TABS, type Tab } from '@orkult/contracts/profile-fields';
import {
  type Audience,
  CreateProfileDenial,
  type Crop,
  type Gender,
  type General,
  type Relationship,
  SetPhotoDenial,
  SetStatusDenial,
  UpdateGeneralDenial,
} from '@orkult/contracts/profiles';
import { redirect } from 'next/navigation';
import { getAccount } from '@/features/account/session.ts';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { apps } from '@/server/apps.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { profiles } from '@/server/profiles.ts';

/** What the form of the general tab shows after it is sent, with what was typed. */
export type GeneralFormState = {
  error?: GeneralFormError;
  typed?: General;
  acceptsTerms?: boolean;
};
type GeneralFormError = 'tooYoung' | 'invalid' | 'terms';

export type PhotoFormState = { error?: 'tooBig' | 'notAPhoto' };

export type StatusFormState = { error?: 'tooLong'; typed?: string };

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
    // The rest of the tab: languages, "interessado em" and "quem sou eu". Saved second, because
    // every refusal a person can meet is above; these are refused only when the form was forged.
    await saveFields(account.userId, 'general', form);
    return undefined;
  });
  if (result) return result;
  redirect('/profile');
}

/** "atualizar" on the tabs social, contato, profissional and pessoal. */
export async function updateFields(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const tab = TABS.find((each) => each !== 'general' && each === read(form, 'tab'));
  if (!tab) return;
  // Something this form could not have sent: nothing is saved.
  await unlessInvalid(saveFields(account.userId, tab, form), undefined);
  redirect('/profile?full=1');
}

export async function setPhoto(_: PhotoFormState, form: FormData): Promise<PhotoFormState> {
  const { account } = await requirePerson();
  const file = form.get('photo');
  if (!(file instanceof File) || file.size === 0) return { error: 'notAPhoto' };
  if (file.size > MAX_PHOTO_BYTES) return { error: 'tooBig' };
  const image = Buffer.from(await file.arrayBuffer());
  const crop = cropOf(read(form, 'crop'));
  const { outcome } = await profiles().setPhoto({ userId: account.userId, image, crop });
  switch (outcome?.$case === 'denial' ? outcome.value : undefined) {
    case SetPhotoDenial.SET_PHOTO_DENIAL_TOO_BIG:
      return { error: 'tooBig' };
    case SetPhotoDenial.SET_PHOTO_DENIAL_NOT_A_PHOTO:
      return { error: 'notAPhoto' };
    default:
      redirect('/profile');
  }
}

export async function setStatus(_: StatusFormState, form: FormData): Promise<StatusFormState> {
  const { account } = await requirePerson();
  const typed = read(form, 'text');
  const { outcome } = await profiles().setStatus({ userId: account.userId, text: typed });
  if (outcome?.$case === 'denial' && outcome.value === SetStatusDenial.SET_STATUS_DENIAL_TOO_LONG) {
    return { error: 'tooLong', typed };
  }
  redirect('/profile');
}

export async function removePhoto(): Promise<void> {
  const { account } = await requirePerson();
  await profiles().removePhoto({ userId: account.userId });
  redirect('/profile/edit');
}

/**
 * The boxes under one's profile, dragged into this order. Apps keeps the order of the apps among
 * themselves, which the left column follows too; Perfil keeps where each box stands.
 */
export async function arrangeBoxes(boxes: string[]): Promise<void> {
  const { account } = await requirePerson();
  const { userId } = account;
  if (!Array.isArray(boxes) || boxes.length > MAX_BOXES || !boxes.every(isBox)) {
    throw new Error('Not boxes of a profile.');
  }
  const { apps: added } = await apps().listAdded({ ownerId: userId, viewerId: userId });
  const appIds = added.flatMap(({ card }) => (card ? [card.appId] : []));
  const dragged = boxes.flatMap((box) => appIds.find((id) => appBox(id) === box) ?? []);
  const arranged = intoPlaces(appIds, (id) => dragged.includes(id), dragged);
  if (arranged.some((id, index) => id !== appIds[index])) {
    await apps().arrangeApps({ userId, appIds: arranged });
  }
  await profiles().updatePage({ userId, order: { boxes } });
}

/** The part chosen in the box "cortar foto"; anything else keeps the whole photo. */
function cropOf(sent: string): Crop | undefined {
  try {
    const { left, top, width, height } = JSON.parse(sent);
    const crop = { left, top, width, height };
    return Object.values(crop).every((value) => Number.isInteger(value) && value >= 0)
      ? crop
      : undefined;
  } catch {
    return undefined;
  }
}

/** Every field of the tab as the form sent it, and every key. */
async function saveFields(userId: string, tab: Tab, form: FormData): Promise<void> {
  const fields = fieldsOf(tab).map(({ name, kind }) => ({
    name,
    values: kind === 'choices' ? readAll(form, name) : [read(form, name)],
  }));
  const keys = keysOf(tab).map((key) => ({
    key,
    audience: Number(read(form, `key:${key}`)) as Audience,
  }));
  await profiles().updateFields({ userId, tab, fields, keys });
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
