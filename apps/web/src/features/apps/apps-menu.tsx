import { getTranslations } from 'next-intl/server';
import { MenuGroup, MenuItem } from '@/features/people/menu-item.tsx';
import { profileLink } from '@/features/people/names.ts';
import { requirePerson } from '@/features/people/person.ts';
import { addedApps } from './added.ts';
import styles from './apps-menu.module.css';
import addIcon from './icons/add.png';
import appIcon from './icons/app.png';
import { canvasLink, directoryLink, myAppsLink } from './links.ts';

/** The capture of oct/2008 lists three apps and then "mais »". */
const LISTED = 3;

type AppsMenuProps = { ownerId: string; own: boolean };

/**
 * "Apps" in the left column (oct/2008): its header with "editar", the first apps with the same
 * small icon each, "mais »" and "+ adicionar apps". Another's column shows the apps on their
 * profile, and only when there are some.
 */
export async function AppsMenu({ ownerId, own }: AppsMenuProps) {
  const t = await getTranslations('Apps');
  const { account } = await requirePerson();
  const added = (await addedApps(ownerId, account.userId)) ?? [];
  if (!own && added.length === 0) return null;
  const cards = added.flatMap(({ card }) => (card ? [card] : []));

  return (
    <MenuGroup>
      <li className={styles.header}>
        {t('menu')}
        {own && <a href={myAppsLink}>{t('edit')}</a>}
      </li>
      {cards.slice(0, LISTED).map((card) => (
        <MenuItem key={card.appId} icon={appIcon}>
          <a
            className={styles.app}
            href={canvasLink(card.appId, own ? undefined : ownerId)}
            title={card.title}
          >
            {card.title}
          </a>
        </MenuItem>
      ))}
      {cards.length > LISTED && (
        <MenuItem>
          <a href={own ? myAppsLink : profileLink(ownerId)}>{t('more')} »</a>
        </MenuItem>
      )}
      {own && (
        <MenuItem icon={addIcon}>
          <a href={directoryLink()}>{t('add')}</a>
        </MenuItem>
      )}
    </MenuGroup>
  );
}
