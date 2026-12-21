/** Someone's scrapbook; one's own without uid, as Orkut wrote it. */
export function scrapsLink(ownerId?: string, page?: Record<string, string>): string {
  const query = new URLSearchParams({ ...(ownerId ? { uid: ownerId } : {}), ...page }).toString();
  return query ? `/scraps?${query}` : '/scraps';
}

/** The folder "spam" of one's own scrapbook. */
export const spamLink = '/scraps/spam';
