import { DEFAULT_SCRAP_PAGE_SIZE } from '@orkult/contracts/scrap-rules';
import { fullName } from '../../../../people/names.ts';
import { cardsOf } from '../../../../people/person.ts';
import type { LatestScrap } from '../../../../scraps/latest-scrap.ts';
import { notifications } from '../../../../server/notifications.ts';
import { scraps } from '../../../../server/scraps.ts';
import { siteRoute } from '../../../../server/site-route.ts';

/** The newest scrap someone else left on one's page, for the alert, or null; not even that when alerts are off. */
export async function GET(request: Request): Promise<Response> {
  return siteRoute(request, async (userId): Promise<{ scrap?: LatestScrap | null }> => {
    const { settings } = await notifications().getSettings({ userId });
    if (!settings?.scrapAlerts) return {};
    const { scraps: newest } = await scraps().listScraps({
      viewerId: userId,
      ownerId: userId,
      pageSize: DEFAULT_SCRAP_PAGE_SIZE,
      page: { $case: 'newest', value: true },
    });
    const scrap = newest.find(({ authorId }) => authorId !== userId);
    const [author] = scrap ? await cardsOf([scrap.authorId]) : [];
    if (!scrap || !author) return { scrap: null };
    return {
      scrap: {
        authorId: author.userId,
        author: fullName(author),
        html: scrap.html,
        sentAt: scrap.sentAt,
      },
    };
  });
}
