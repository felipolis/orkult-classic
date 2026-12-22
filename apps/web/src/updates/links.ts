/** "atualizações dos meus amigos", from the newest or after an update already seen. */
export function updatesLink(after?: string): string {
  return after ? `/updates?after=${after}` : '/updates';
}

/** The updates of one friend, from the "atualizações" of their left column. */
export function friendUpdatesLink(uid: string, after?: string): string {
  return `/updates/friend?uid=${uid}${after ? `&after=${after}` : ''}`;
}

/** "minhas atualizações", from the newest or after an update already seen. */
export function myUpdatesLink(after?: string): string {
  return after ? `/updates/mine?after=${after}` : '/updates/mine';
}
