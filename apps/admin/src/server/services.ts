import 'server-only';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { lazyConnection } from '@orkult/contracts/calls';
import { type ModerationServer, ModerationService } from '@orkult/contracts/moderation';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from './settings.ts';

const DEADLINE_MS = 5_000;

/** Contas: who is signed in, and whether they are of the staff. */
export const accounts = lazyConnection<AccountsServer>(
  AccountsService,
  () => readSettings().ACCOUNTS_ADDRESS,
  DEADLINE_MS,
);

/** Perfil: the names and photos of who reported, who is reported and who of the staff acted. */
export const profiles = lazyConnection<ProfilesServer>(
  ProfilesService,
  () => readSettings().PROFILES_ADDRESS,
  DEADLINE_MS,
);

/** Moderação: the cases. It asks Contas again whether whoever calls is of the staff. */
export const moderation = lazyConnection<ModerationServer>(
  ModerationService,
  () => readSettings().MODERATION_ADDRESS,
  DEADLINE_MS,
);
