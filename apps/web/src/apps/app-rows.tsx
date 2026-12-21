import type { AppCard } from '@orkult/contracts/apps';
import { getTranslations } from 'next-intl/server';
import { AppLogo } from './app-logo.tsx';
import styles from './app-rows.module.css';
import { appInfoLink } from './links.ts';
import side from './side-apps.module.css';
import { Stars } from './stars.tsx';

/**
 * "mais popular" of the directory (oct/2008): the 120×60 picture, the name in bold, "Por" the
 * author, what it does, and the stars at the right; rows light blue and white in turn.
 */
export async function AppRows({ cards }: { cards: AppCard[] }) {
  const t = await getTranslations('Apps');
  return (
    <ul className={styles.rows}>
      {cards.map((card) => (
        <li key={card.appId}>
          <AppLogo url={card.thumbnailUrl} />
          <div className={styles.about}>
            <div className={styles.top}>
              <a className={styles.name} href={appInfoLink(card.appId)}>
                {card.title}
              </a>
              <Stars tenths={card.rating} />
            </div>
            <span className={styles.author}>{t('by', { author: card.author })}</span>
            <p className={styles.description}>{card.description}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A box of the right column: "aplicativos dos meus amigos" and "adições mais recentes". */
export async function SideApps({ cards }: { cards: AppCard[] }) {
  const t = await getTranslations('Apps');
  return (
    <ul className={side.side}>
      {cards.map((card) => (
        <li key={card.appId}>
          <AppLogo url={card.thumbnailUrl} small />
          <div className={styles.about}>
            <a className={styles.name} href={appInfoLink(card.appId)}>
              {card.title}
            </a>
            <span className={styles.author}>{t('by', { author: card.author })}</span>
            <p className={side.short}>{card.description}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
