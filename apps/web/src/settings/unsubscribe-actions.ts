'use server';

import { read } from '../forms/read.ts';
import { unlessInvalid } from '../server/connect.ts';
import { notifications } from '../server/notifications.ts';
import { emailLabelOf } from './email-labels.ts';

/** What the page says after the click. */
export type UnsubscribeState =
  | { done?: undefined }
  | { done: 'kind'; label: NonNullable<ReturnType<typeof emailLabelOf>> }
  | { done: 'address' }
  | { done: 'invalid' };

/** No one needs to sign in: the link itself says who and what, and it cannot be forged. */
export async function unsubscribe(_: UnsubscribeState, form: FormData): Promise<UnsubscribeState> {
  const token = read(form, 't');
  const answer = await unlessInvalid(notifications().unsubscribe({ token }), undefined);
  const result = answer?.result;
  if (result?.$case === 'addressBlocked') return { done: 'address' };
  const label = result?.$case === 'turnedOff' ? emailLabelOf(result.value) : undefined;
  return label ? { done: 'kind', label } : { done: 'invalid' };
}
