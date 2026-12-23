export type SettingsTab = 'general' | 'privacy' | 'notifications' | 'chat';

/** "configurações", on one of its tabs; "geral" opens first, as GeneralSettings.aspx did. */
export function settingsLink(tab?: SettingsTab): string {
  return tab ? `/settings?tab=${tab}` : '/settings';
}

/** "excluir minha conta do orkult", or the page that says it was done. */
export function deleteAccountLink(done = false): string {
  return done ? '/settings/delete?done' : '/settings/delete';
}
