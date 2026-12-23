/** What the "spam" folder keeps, each on its own tab: scraps when none is named. */
export const SPAM_TABS = ['scraps', 'messages', 'requests'] as const;
export type SpamTab = (typeof SPAM_TABS)[number];

export function spamLink(tab: SpamTab = 'scraps', page?: Record<string, string>): string {
  const query = new URLSearchParams({
    ...(tab === 'scraps' ? {} : { tab }),
    ...page,
  }).toString();
  return query ? `/spam?${query}` : '/spam';
}

export function spamTabNamed(text: string | undefined): SpamTab {
  return SPAM_TABS.find((tab) => tab === text) ?? 'scraps';
}
