/** "atualizações dos meus amigos", from the newest or after an update already seen. */
export function updatesLink(after?: string): string {
  return after ? `/updates?after=${after}` : '/updates';
}

/** "minhas atualizações", from the newest or after an update already seen. */
export function myUpdatesLink(after?: string): string {
  return after ? `/updates/mine?after=${after}` : '/updates/mine';
}

export type SettingsTab = 'privacy' | 'notifications' | 'chat';

/** "configurações", on one of its tabs. */
export function settingsLink(tab: SettingsTab = 'privacy'): string {
  return `/settings?tab=${tab}`;
}
