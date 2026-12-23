/**
 * "diretório de aplicativos", from "+ adicionar apps", or what "pesquisar aplicativos" found
 * there; page 1 has no number in its address.
 */
export function directoryLink(page = 1, words = ''): string {
  const query = new URLSearchParams({
    ...(words ? { q: words } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
  }).toString();
  return query ? `/apps?${query}` : '/apps';
}

/** The page about an app: what it does, its ratings, and where one adds it. */
export function appInfoLink(appId: string): string {
  return `/app/info?id=${encodeURIComponent(appId)}`;
}

/** The app itself, on the whole page; someone else's when it names its owner. */
export function canvasLink(appId: string, ownerId?: string): string {
  const query = new URLSearchParams({ id: appId, ...(ownerId ? { uid: ownerId } : {}) });
  return `/app?${query}`;
}

/** "meus aplicativos": the order of one's apps, where each shows, and removing them. */
export const myAppsLink = '/apps/mine';

/** "desenvolvedores": sending an app, and how the staff answered. */
export function developersLink(note?: string): string {
  return note ? `/apps/developers?note=${note}` : '/apps/developers';
}

/** The manual of who writes an app. */
export const appGuideLink = '/apps/developers/guide';
