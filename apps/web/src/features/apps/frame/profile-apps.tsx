import { OPEN_ON_PROFILE } from '@orkult/contracts/app-rules';
import { View } from '@orkult/contracts/apps';
import { appBox } from '@orkult/contracts/profile-boxes';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { SeeApp } from '@/components/see-app.tsx';
import { reportLink } from '@/features/moderation/links.ts';
import { apps } from '@/server/apps.ts';
import { addedApps } from '../added.ts';
import { AppTools } from '../app-tools.tsx';
import appIcon from '../icons/app.png';
import { canvasLink } from '../links.ts';
import { ProfileAppBox } from './profile-app-box.tsx';

type ProfileAppsProps = { ownerId: string; viewerId: string; own: boolean };

/** A box of the profile, by the name its order is kept with. */
export type ProfileBox = { name: string; title: string; node: ReactNode };

/**
 * The apps on a profile, in the owner's order (DG 0.8): the first three open, the rest collapsed.
 * The owner's boxes carry the wrench, where an app is hidden from the profile, and the trash.
 */
export async function appBoxes({
  ownerId,
  viewerId,
  own,
}: ProfileAppsProps): Promise<ProfileBox[]> {
  const added = (await addedApps(ownerId, viewerId)) ?? [];
  const shown = added.flatMap(({ card, addition }) => (card && addition?.onProfile ? [card] : []));
  if (shown.length === 0) return [];
  const t = await getTranslations('ProfileApps');
  // A box that cannot be opened now shows collapsed, and tries again when it is expanded.
  const opened = await Promise.all(
    shown.slice(0, OPEN_ON_PROFILE).map((card) =>
      apps()
        .openApp({ viewerId, ownerId, appId: card.appId, view: View.VIEW_PROFILE })
        .then(({ opened: frame }) => frame)
        .catch(() => undefined),
    ),
  );

  return shown.map((card, index) => ({
    name: appBox(card.appId),
    title: card.title,
    node: (
      <ProfileAppBox
        ownerId={ownerId}
        appId={card.appId}
        title={card.title}
        opened={opened[index]}
        tools={own && <AppTools appId={card.appId} back="profile" />}
        footer={
          <>
            {/* Its developer does not report their own app. */}
            {card.developerId !== viewerId && (
              <a href={reportLink('app', card.appId)}>{t('report')}</a>
            )}
            <SeeApp icon={appIcon} href={canvasLink(card.appId, own ? undefined : ownerId)} />
          </>
        }
      />
    ),
  }));
}
