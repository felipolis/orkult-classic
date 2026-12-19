import 'server-only';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Perfil service. */
export const profiles = lazyService<ProfilesServer>(
  ProfilesService,
  () => readSettings().PROFILES_ADDRESS,
);
