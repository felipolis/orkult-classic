'use server';

import { status } from '@grpc/grpc-js';
import { VideoDenial } from '@orkult/contracts/media';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { readReach, VIDEOS_AUDIENCE } from '@/features/settings/reach.ts';
import { read } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { media } from '@/server/media.ts';
import { videosLink } from './links.ts';

// Whose videos change is always whoever is signed in, never someone the form names.

export type VideoFormState = {
  error?: 'invalidUrl' | 'notFound' | 'alreadyAdded' | 'tooMany' | 'tooLong' | 'notNow';
  typed?: string;
};

const ERRORS: Record<VideoDenial, VideoFormState['error']> = {
  [VideoDenial.VIDEO_DENIAL_UNSPECIFIED]: 'invalidUrl',
  [VideoDenial.VIDEO_DENIAL_INVALID_URL]: 'invalidUrl',
  [VideoDenial.VIDEO_DENIAL_NOT_FOUND]: 'notFound',
  [VideoDenial.VIDEO_DENIAL_ALREADY_ADDED]: 'alreadyAdded',
  [VideoDenial.VIDEO_DENIAL_TOO_MANY]: 'tooMany',
  [VideoDenial.VIDEO_DENIAL_TOO_LONG]: 'tooLong',
  [VideoDenial.UNRECOGNIZED]: 'invalidUrl',
};

/** "Adicionar vídeo": the address of a YouTube video; its title comes from YouTube. */
export async function addVideo(_: VideoFormState, form: FormData): Promise<VideoFormState> {
  const { account } = await requirePerson();
  const typed = read(form, 'url');
  let answer: Awaited<ReturnType<ReturnType<typeof media>['addVideo']>> | undefined;
  try {
    answer = await unlessInvalid(
      media().addVideo({ ownerId: account.userId, url: typed }),
      undefined,
    );
  } catch (error) {
    // YouTube did not answer: nothing was added, and it can be tried again.
    if ((error as { code?: unknown }).code === status.UNAVAILABLE)
      return { error: 'notNow', typed };
    throw error;
  }
  const outcome = answer?.outcome;
  if (!outcome || outcome.$case === 'denial') {
    return { error: outcome ? ERRORS[outcome.value] : 'invalidUrl', typed };
  }
  redirect(videosLink(undefined, outcome.value.id));
}

export async function editVideo(_: VideoFormState, form: FormData): Promise<VideoFormState> {
  const { account } = await requirePerson();
  const videoId = read(form, 'id');
  const answer = await unlessInvalid(
    media().editVideo({
      ownerId: account.userId,
      videoId,
      title: read(form, 'title'),
      description: read(form, 'description'),
    }),
    { denial: VideoDenial.VIDEO_DENIAL_TOO_LONG },
  );
  if (answer.denial !== undefined) return { error: ERRORS[answer.denial] };
  redirect(videosLink(undefined, videoId));
}

export async function removeVideo(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    media().removeVideo({ ownerId: account.userId, videoId: read(form, 'id') }),
    undefined,
  );
  redirect(videosLink());
}

/** Who sees all of one's videos (dez/2007, "amigos de amigos" since abr/2008). */
export async function setVideosAudience(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const reach = readReach(form, 'audience');
  if (reach)
    await media().setVideosAudience({ ownerId: account.userId, audience: VIDEOS_AUDIENCE[reach] });
  redirect(videosLink());
}
