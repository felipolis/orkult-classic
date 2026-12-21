import { OPEN_ON_PROFILE } from '@orkult/contracts/app-rules';
import { View } from '@orkult/contracts/apps';
import { LinkButton } from '@orkult/ui';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { reportLink } from '../moderation/links.ts';
import wrenchIcon from '../people/icons/wrench.png';
import { apps } from '../server/apps.ts';
import { removeApp, setAppSettings } from './actions.ts';
import { addedApps } from './added.ts';
import { canvasLink, myAppsLink } from './links.ts';
import { ProfileAppBox } from './profile-app-box.tsx';
import styles from './profile-apps.module.css';

type ProfileAppsProps = { ownerId: string; viewerId: string; own: boolean };

/**
 * The apps on a profile, in the owner's order (DG 0.8): the first three open, the rest collapsed.
 * The owner's boxes carry the wrench and a menu to hide the app from the profile or remove it.
 */
export async function ProfileApps({ ownerId, viewerId, own }: ProfileAppsProps) {
  const added = (await addedApps(ownerId, viewerId)) ?? [];
  const shown = added.flatMap(({ card, addition }) =>
    card && addition?.onProfile ? [{ card, addition }] : [],
  );
  if (shown.length === 0) return null;
  const t = await getTranslations('ProfileApps');
  // A box that cannot be opened now shows collapsed, and tries again when it is expanded.
  const opened = await Promise.all(
    shown.slice(0, OPEN_ON_PROFILE).map(({ card }) =>
      apps()
        .openApp({ viewerId, ownerId, appId: card.appId, view: View.VIEW_PROFILE })
        .then(({ opened: frame }) => frame)
        .catch(() => undefined),
    ),
  );

  return shown.map(({ card, addition }, index) => {
    // Its developer does not report their own app.
    const report = card.developerId !== viewerId && (
      <a href={reportLink('app', card.appId)}>{t('report')}</a>
    );
    return (
      <ProfileAppBox
        key={card.appId}
        ownerId={ownerId}
        appId={card.appId}
        title={card.title}
        href={canvasLink(card.appId, own ? undefined : ownerId)}
        opened={opened[index]}
        tools={
          own ? (
            <>
              <a href={myAppsLink} title={t('settings')}>
                <Image src={wrenchIcon} width={16} height={16} alt={t('settings')} />
              </a>
              <details className={styles.menu}>
                <summary>{t('menu')}</summary>
                <div className={styles.choices}>
                  <form action={setAppSettings}>
                    <input type="hidden" name="id" value={card.appId} />
                    <input type="hidden" name="back" value="profile" />
                    {addition.postsUpdates && (
                      <input type="hidden" name="postsUpdates" value="on" />
                    )}
                    <LinkButton>{t('hide')}</LinkButton>
                  </form>
                  <form action={removeApp}>
                    <input type="hidden" name="id" value={card.appId} />
                    <input type="hidden" name="back" value="profile" />
                    <LinkButton>{t('remove')}</LinkButton>
                  </form>
                  {report}
                </div>
              </details>
            </>
          ) : (
            report
          )
        }
      />
    );
  });
}
