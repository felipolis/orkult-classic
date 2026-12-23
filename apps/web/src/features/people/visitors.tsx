import { getTranslations } from 'next-intl/server';
import { settingsLink } from '@/features/settings/links.ts';
import { profiles } from '@/server/profiles.ts';
import { fullName, profileLink } from './names.ts';
import { cardsOf } from './person.ts';
import styles from './visitors.module.css';

/**
 * "Visualizações de seu perfil" and "Seus visitantes recentes", made once a day by Perfil.
 * The 2007 capture also shows last week and yesterday; the 2008 Help speaks only of the total.
 */
export async function Visitors({ ownerId }: { ownerId: string }) {
  const t = await getTranslations('Visitors');
  const recent = await profiles()
    .getVisitors({ ownerId })
    .catch(() => undefined);
  if (!recent) return null;
  const cards = await cardsOf(recent.visitorIds);
  return (
    <div className={styles.visitors}>
      <p>
        <b>{t('views')}</b> {recent.views}
      </p>
      {recent.hidesVisits && (
        <p>
          {t.rich('hidden', {
            link: (words) => <a href={settingsLink('privacy')}>{words}</a>,
          })}
        </p>
      )}
      {cards.length > 0 && (
        <p>
          <b>{t('recent')}</b>{' '}
          {cards.map((card, index) => (
            <span key={card.userId}>
              {index > 0 && ', '}
              <a href={profileLink(card.userId)}>{fullName(card)}</a>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
