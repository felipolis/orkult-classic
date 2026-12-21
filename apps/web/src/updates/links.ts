/** "atualizações dos meus amigos", from the newest or after an update already seen. */
export function updatesLink(after?: string): string {
  return after ? `/updates?after=${after}` : '/updates';
}

/** "minhas atualizações", from the newest or after an update already seen. */
export function myUpdatesLink(after?: string): string {
  return after ? `/updates/mine?after=${after}` : '/updates/mine';
}
