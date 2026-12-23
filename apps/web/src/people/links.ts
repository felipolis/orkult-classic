type FriendsPage = {
  /** Whose friends; none for one's own. */
  uid?: string;
  /** Only the ones in this group of one's own. */
  group?: string;
  /** Only the ones in common with whoever is signed in. */
  mutual?: boolean;
  page?: number;
  /** The friend whose groups are open. */
  edit?: string;
  /** The group some friends were just put in. */
  added?: string;
};

/** "meus amigos", or somebody's. */
export function friendsLink({
  uid,
  group,
  mutual,
  page = 1,
  edit,
  added,
}: FriendsPage = {}): string {
  const query = new URLSearchParams({
    ...(uid ? { uid } : {}),
    ...(group ? { group } : {}),
    ...(mutual ? { mutual: '1' } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
    ...(edit ? { edit } : {}),
    ...(added ? { added } : {}),
  }).toString();
  return `/friends${query && `?${query}`}${edit ? `#${edit}` : ''}`;
}

export const friendsMapLink = '/friends/map';
/** "mais >>" of the box "convidar amigos": many at once, with a message. */
export const inviteLink = '/friends/invite';

export type List = 'crushes' | 'hot' | 'bookmarks' | 'ignored';
export const LISTS: readonly List[] = ['crushes', 'hot', 'bookmarks', 'ignored'];

/** "listas", on one of its tabs. */
export function listsLink(list?: List): string {
  return list ? `/lists?list=${list}` : '/lists';
}
