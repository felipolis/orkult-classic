'use server';

import type { Language } from '@orkult/contracts/account-rules';
import { LogInDenial } from '@orkult/contracts/accounts';
import { Audience } from '@orkult/contracts/chat';
import { EmailKind } from '@orkult/contracts/notifications';
import { redirect } from 'next/navigation';
import { endSession } from '../account/session.ts';
import { read, readAll } from '../forms/read.ts';
import { changeLanguage } from '../i18n/change-language.ts';
import { requirePerson } from '../people/person.ts';
import { accounts } from '../server/accounts.ts';
import { chat } from '../server/chat.ts';
import { clientAddress } from '../server/client-address.ts';
import { unlessInvalid } from '../server/connect.ts';
import { media } from '../server/media.ts';
import { notifications } from '../server/notifications.ts';
import { profiles } from '../server/profiles.ts';
import { scraps } from '../server/scraps.ts';
import { deleteAccountLink, settingsLink } from './links.ts';
import { FEEDS_AUDIENCE, REACH, readReach, VIDEOS_AUDIENCE } from './reach.ts';

// Who acts is always whoever is signed in, never someone the form names.

/** "geral": the language, for the site and the e-mails, and the safety filter. */
export async function saveGeneralSettings(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await Promise.all([
    changeLanguage(read(form, 'language') as Language),
    accounts().setSafetyFilter({ userId: account.userId, on: read(form, 'filter') !== 'off' }),
  ]);
  redirect(`${settingsLink('general')}&saved`);
}

/**
 * "privacidade": each choice goes to the service that keeps it, all at once. A form that does not
 * send all six selects was not made by this page, and changes nothing.
 */
export async function savePrivacySettings(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const userId = account.userId;
  const [writers, readers, testimonials, commenters, videos, feeds] = [
    'scrapWriters',
    'scrapReaders',
    'testimonialReaders',
    'photoCommenters',
    'videoViewers',
    'feedReaders',
  ].map((field) => readReach(form, field));
  if (!writers || !readers || !testimonials || !commenters || !videos || !feeds) {
    redirect(settingsLink('privacy'));
  }
  await Promise.all([
    scraps().setPrivacy({
      userId,
      privacy: {
        writers: REACH[writers],
        readers: REACH[readers],
        testimonialReaders: REACH[testimonials],
      },
    }),
    media().setPhotoSettings({
      userId,
      settings: { commenters: REACH[commenters], taggable: read(form, 'noTags') !== 'on' },
    }),
    media().setVideosAudience({ ownerId: userId, audience: VIDEOS_AUDIENCE[videos] }),
    profiles().setFeedsAudience({ userId, audience: FEEDS_AUDIENCE[feeds] }),
    profiles().setHidesVisits({ userId, hides: read(form, 'hideVisits') === 'on' }),
    notifications().saveUpdateSettings({
      userId,
      hideMyUpdates: read(form, 'mine') === 'hide',
      hideFriendsUpdates: read(form, 'friends') === 'hide',
    }),
  ]);
  redirect(`${settingsLink('privacy')}&saved`);
}

/**
 * "excluir minha conta do orkult": the password again, then everything goes and the session
 * ends. A wrong or empty password is told as wrong.
 */
export async function deleteAccount(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const answer = await unlessInvalid(
    accounts().deleteAccount({
      userId: account.userId,
      password: read(form, 'password'),
      clientAddress: await clientAddress(),
    }),
    undefined,
  );
  if (answer?.outcome?.$case === 'erased') {
    await endSession();
    redirect(deleteAccountLink(true));
  }
  const tooMany =
    answer?.outcome?.$case === 'denial' &&
    answer.outcome.value === LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS;
  redirect(`${deleteAccountLink()}?erro=${tooMany ? 'tentativas' : 'senha'}`);
}

/** "notificações": a box for each kind of e-mail; the ones not checked are not wanted. */
export async function saveEmailSettings(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const checked = new Set(readAll(form, 'email'));
  const emails = Object.values(EmailKind)
    .filter((kind): kind is EmailKind => typeof kind === 'number' && kind > 0)
    .map((kind) => ({ kind, wanted: checked.has(String(kind)) }));
  await notifications().saveEmailSettings({ userId: account.userId, emails });
  redirect(`${settingsLink('notifications')}&saved`);
}

/** "bate-papo": who sees when the person is on line. */
export async function saveChatSettings(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await chat().saveChatSettings({
    userId: account.userId,
    audience:
      read(form, 'audience') === 'all'
        ? Audience.AUDIENCE_ALL_FRIENDS
        : Audience.AUDIENCE_CHAT_LIST,
  });
  redirect(`${settingsLink('chat')}&saved`);
}

/** A friend put on the chat list, or taken off it. */
export async function changeChatList(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    chat().changeChatList({
      userId: account.userId,
      friendId: read(form, 'uid'),
      onList: read(form, 'list') === 'on',
    }),
    undefined,
  );
  redirect(`${settingsLink('chat')}&saved`);
}
