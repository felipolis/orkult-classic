import 'server-only';
import { lazyConnection } from '@orkult/contracts/calls';
import { type ModerationServer, ModerationService } from '@orkult/contracts/moderation';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { type StaffServer, StaffService } from '@orkult/contracts/staff';
import { readSettings } from './settings.ts';

const DEADLINE_MS = 5_000;

/** Equipe: who of the staff is signed in, their role, and the team. */
export const staffService = lazyConnection<StaffServer>(
  StaffService,
  () => readSettings().STAFF_ADDRESS,
  DEADLINE_MS,
);

/** Perfil: the names of who reported and who is reported. */
export const profiles = lazyConnection<ProfilesServer>(
  ProfilesService,
  () => readSettings().PROFILES_ADDRESS,
  DEADLINE_MS,
);

/** Moderação: the cases. It asks Equipe again who is calling, and what their role allows. */
export const moderation = lazyConnection<ModerationServer>(
  ModerationService,
  () => readSettings().MODERATION_ADDRESS,
  DEADLINE_MS,
);
