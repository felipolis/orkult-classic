import type { GetSummaryResponse } from '@orkult/contracts/media';
import { inOrder, intoPlaces } from '@orkult/contracts/profile-boxes';
import { getTranslations } from 'next-intl/server';
import { appBoxes, type ProfileBox } from '@/features/apps/frame/profile-apps.tsx';
import type { FullProfile } from '@/features/people/person.ts';
import { RecentPhotos, RecentVideos } from '@/features/photos/recent-media.tsx';
import { ProfileTestimonials } from '@/features/testimonials/profile-testimonials.tsx';

type ProfileBoxesOf = {
  profile: FullProfile;
  viewerId: string;
  own: boolean;
  /** Absent when Mídia did not answer: the photos and videos are left out. */
  summary: GetSummaryResponse | undefined;
};

/**
 * The boxes under a profile, in the order its owner left them; until then the photos, the videos,
 * the apps and the testimonials [inferred]. Nothing shows where there is nothing to see, or where
 * the owner turned the box off.
 */
export async function profileBoxes(props: ProfileBoxesOf): Promise<ProfileBox[]> {
  const { profile, viewerId, own, summary } = props;
  const { card, page } = profile;
  const media = await getTranslations('RecentMedia');
  const testimonials = await getTranslations('Testimonials');
  const uid = own ? undefined : card.userId;
  const boxes: ProfileBox[] = [];
  if (summary?.recentPhotos.length && page?.showsPhotos) {
    const title = own ? media('myPhotos') : media('theirPhotos', { name: card.firstName });
    const node = <RecentPhotos summary={summary} title={title} uid={uid} />;
    boxes.push({ name: 'photos', title, node });
  }
  if (summary?.recentVideos.length && page?.showsVideos) {
    const title = own ? media('myVideos') : media('theirVideos', { name: card.firstName });
    const node = <RecentVideos summary={summary} title={title} uid={uid} />;
    boxes.push({ name: 'videos', title, node });
  }
  const apps = await appBoxes({ ownerId: card.userId, viewerId, own });
  boxes.push(...apps, {
    name: 'testimonials',
    title: testimonials('testimonials'),
    node: <ProfileTestimonials owner={card} viewerId={viewerId} own={own} />,
  });
  // Among themselves the apps keep the order Apps has, as on the left column.
  return intoPlaces(inOrder(boxes, page?.boxes ?? []), (box) => apps.includes(box), apps);
}
