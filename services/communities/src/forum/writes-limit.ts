import { POSTS_PER_MINUTE } from '@orkult/contracts/community-rules';
import type { FloodLimit } from '@orkult/service-kit';

/** What one person writes in a minute, in any community: topics, posts, polls and events. */
export const WRITES: FloodLimit = {
  name: 'communities:writes',
  times: POSTS_PER_MINUTE,
  everySeconds: 60,
};
