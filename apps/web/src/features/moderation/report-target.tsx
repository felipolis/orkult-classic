import 'server-only';
import { AppState } from '@orkult/contracts/apps';
import type { ReactNode } from 'react';
import { AppLogo } from '@/features/apps/app-logo.tsx';
import { appInfoLink } from '@/features/apps/links.ts';
import { communityView } from '@/features/communities/community.ts';
import { CommunityColumn } from '@/features/communities/community-column.tsx';
import { CommunityPhoto } from '@/features/communities/community-photo.tsx';
import { communityLink } from '@/features/communities/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import type { Person } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { photoLink } from '@/features/photos/links.ts';
import { Thumb } from '@/features/photos/thumb.tsx';
import { ownerSeenBy } from '@/features/photos/viewing.ts';
import { apps } from '@/server/apps.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { media } from '@/server/media.ts';
import type { ReportedKind } from './reasons.ts';

/** What is reported, as the page "denunciar abuso" shows it, and the left column around it. */
export type ReportTarget = {
  /** Its name, or the name of who is reported. */
  name: string;
  link: string;
  picture: ReactNode;
  side: ReactNode;
};

/**
 * What the reporter sees of what they report; nothing when they cannot see it, or it is their
 * own. The service checks the same again when the report is sent.
 */
export async function reportTargetOf(
  person: Person,
  kind: ReportedKind,
  id: string,
): Promise<ReportTarget | undefined> {
  const viewerId = person.account.userId;
  switch (kind) {
    case 'profile':
    case 'chat': {
      if (id === viewerId) return undefined;
      const seen = await unlessInvalid(ownerSeenBy(person, id), undefined);
      if (!seen) return undefined;
      const { card } = seen.owner;
      return {
        name: fullName(card),
        link: profileLink(card.userId),
        picture: <PersonPhoto card={card} size="small" />,
        side: <PersonColumn owner={seen.owner} relation={seen.relation} />,
      };
    }
    case 'community': {
      const view = await communityView(id);
      if (!view) return undefined;
      const { community } = view;
      return {
        name: community.name,
        link: communityLink(community.id),
        picture: <CommunityPhoto community={community} size="small" />,
        side: <CommunityColumn view={view} />,
      };
    }
    case 'photo': {
      const answer = await unlessInvalid(media().getPhoto({ photoId: id, viewerId }), undefined);
      const photo = answer?.photo;
      if (!photo || photo.ownerId === viewerId) return undefined;
      const seen = await ownerSeenBy(person, photo.ownerId);
      return {
        name: photo.caption || answer.album?.title || '',
        link: photoLink(photo.id),
        picture: (
          <Thumb
            files={photo.files}
            alt={photo.caption}
            unsafe={photo.unsafe}
            ownerId={photo.ownerId}
          />
        ),
        side: seen && <PersonColumn owner={seen.owner} relation={seen.relation} />,
      };
    }
    // Only an app in the directory, and never by its own developer.
    case 'app': {
      const card = (await unlessInvalid(apps().getApp({ viewerId, appId: id }), undefined))?.card;
      if (!card || card.state !== AppState.APP_STATE_APPROVED || card.developerId === viewerId) {
        return undefined;
      }
      return {
        name: card.title,
        link: appInfoLink(card.appId),
        picture: <AppLogo url={card.thumbnailUrl} small />,
        side: <PersonColumn owner={person.profile} />,
      };
    }
  }
}
