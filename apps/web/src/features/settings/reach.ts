import { Reach } from '@orkult/contracts/friends';
import { VideosAudience } from '@orkult/contracts/media';
import { Audience } from '@orkult/contracts/profiles';
import { read } from '@/lib/read-form.ts';

/** The three choices of every select of the privacy tab: "amigos · amigos dos amigos · todos". */
export const REACHES = ['friends', 'friendsOfFriends', 'everyone'] as const;
export type ReachName = (typeof REACHES)[number];

// The same three, as the services number them: scraps and photos share one list.
export const REACH: Record<ReachName, Reach> = {
  friends: Reach.REACH_FRIENDS,
  friendsOfFriends: Reach.REACH_FRIENDS_OF_FRIENDS,
  everyone: Reach.REACH_EVERYONE,
};
export const VIDEOS_AUDIENCE: Record<ReachName, VideosAudience> = {
  friends: VideosAudience.VIDEOS_AUDIENCE_FRIENDS,
  friendsOfFriends: VideosAudience.VIDEOS_AUDIENCE_FRIENDS_OF_FRIENDS,
  everyone: VideosAudience.VIDEOS_AUDIENCE_EVERYONE,
};
/** Of the feeds, and of the whole profile. */
export const PROFILE_AUDIENCE: Record<ReachName, Audience> = {
  friends: Audience.AUDIENCE_FRIENDS,
  friendsOfFriends: Audience.AUDIENCE_FRIENDS_OF_FRIENDS,
  everyone: Audience.AUDIENCE_EVERYONE,
};

/** The choice whose number a service gave, or the fallback when it gave none it knows. */
export function reachNamed<Value>(
  choices: Record<ReachName, Value>,
  value: Value | undefined,
  fallback: ReachName,
): ReachName {
  return REACHES.find((name) => choices[name] === value) ?? fallback;
}

/** The choice a form sent; anything else is no choice. */
export function readReach(form: FormData, field: string): ReachName | undefined {
  const sent = read(form, field);
  return REACHES.find((name) => name === sent);
}
