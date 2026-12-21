import { Reason } from '@orkult/contracts/reports';
import { communities, media, profiles } from './services.ts';

/**
 * A few reports, so the panel of the staff has a queue: a profile two friends doubt, a photo and
 * a community reported for little reason, to be dismissed. A second run adds nothing: Moderação
 * counts one report per person and case.
 */
export async function addReports(id: (key: string) => string): Promise<void> {
  for (const [reporter, details] of [
    ['grace', 'Henry never uses the internet, this cannot be him.'],
    ['isla', 'Same photo as the real Henry, but nobody knows this profile.'],
  ] as const) {
    const { reported } = await profiles.reportProfile({
      reporterId: id(reporter),
      profileId: id('henry'),
      reason: Reason.REASON_FAKE,
      details,
    });
    if (!reported) throw new Error(`${reporter} could not report Henry`);
  }

  const { reported: photo } = await media.reportPhoto({
    reporterId: id('chloe'),
    photoId: await photoOf(id('ben'), 'Saturday football', 'After the rain...'),
    reason: Reason.REASON_INAPPROPRIATE_PHOTO,
    details: 'Muddy boots, gross.',
  });
  if (!photo) throw new Error("chloe could not report Ben's photo");

  const { reported: community } = await communities.reportCommunity({
    reporterId: id('noah'),
    communityId: await communityOf(id('isla'), 'Cats Rule'),
    reason: Reason.REASON_OTHER,
    details: 'Where are the dogs?',
  });
  if (!community) throw new Error('noah could not report Cats Rule');
}

async function photoOf(ownerId: string, title: string, caption: string): Promise<string> {
  const { albums } = await media.listAlbums({ ownerId, viewerId: ownerId });
  const album = albums.find((owned) => owned.title === title);
  const { photos } = await media.getAlbum({ albumId: album?.id ?? '', viewerId: ownerId });
  const photo = photos.find((kept) => kept.caption === caption);
  if (!photo) throw new Error(`No photo "${caption}" in ${title}`);
  return photo.id;
}

async function communityOf(ownerId: string, name: string): Promise<string> {
  for (let page = 1; ; page++) {
    const { communities: listed } = await communities.listCommunitiesOf({ userId: ownerId, page });
    const found = listed.find(({ community }) => community?.name === name)?.community;
    if (found) return found.id;
    if (listed.length === 0) throw new Error(`No community ${name}`);
  }
}
