import 'server-only';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Amigos service. */
export const friends = lazyService<FriendsServer>(
  FriendsService,
  () => readSettings().FRIENDS_ADDRESS,
);
