'use server';

import { WriteTestimonialDenial } from '@orkult/contracts/testimonials';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { testimonials } from '@/server/testimonials.ts';
import { testimonialsLink } from './links.ts';

// Who writes, answers or removes is always whoever is signed in, never someone the form names.

export type WriteFormState = {
  error?: 'empty' | 'tooLong' | 'notFriends' | 'alreadyWaiting';
  typed?: string;
};

/** A denial this site does not know yet reads as the strictest one. */
const ERRORS: Partial<Record<WriteTestimonialDenial, WriteFormState['error']>> = {
  [WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_NOT_FRIENDS]: 'notFriends',
  [WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_TOO_LONG]: 'tooLong',
  [WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_EMPTY]: 'empty',
  [WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_ALREADY_WAITING]: 'alreadyWaiting',
};

export async function writeTestimonial(_: WriteFormState, form: FormData): Promise<WriteFormState> {
  const { account } = await requirePerson();
  const ownerId = read(form, 'uid');
  const typed = read(form, 'text');
  // A forged id is someone this person cannot write about.
  const { outcome } = await unlessInvalid(
    testimonials().writeTestimonial({ authorId: account.userId, ownerId, text: typed }),
    { outcome: undefined },
  );
  if (!outcome) return { error: 'notFriends', typed };
  if (outcome?.$case === 'denial') return { error: ERRORS[outcome.value] ?? 'notFriends', typed };
  redirect(testimonialsLink('written'));
}

/** "aceitar" or "recusar", on one's own testimonials page. */
export async function answerTestimonial(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    testimonials().answerTestimonial({
      ownerId: account.userId,
      testimonialId: read(form, 'id'),
      accept: read(form, 'answer') === 'accept',
    }),
    undefined,
  );
  redirect(testimonialsLink());
}

/** "remover": the author or the owner; back to the page it was removed from. */
export async function removeTestimonial(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    testimonials().removeTestimonial({ userId: account.userId, testimonialId: read(form, 'id') }),
    undefined,
  );
  const back = read(form, 'back');
  redirect(back.startsWith('/testimonials') ? back : testimonialsLink());
}
