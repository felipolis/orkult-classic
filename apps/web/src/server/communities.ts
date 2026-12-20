import 'server-only';
import { type CommunitiesServer, CommunitiesService } from '@orkult/contracts/communities';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Comunidades service: communities, members, forum, polls and events. */
export const communities = lazyService<CommunitiesServer>(
  CommunitiesService,
  () => readSettings().COMMUNITIES_ADDRESS,
);
