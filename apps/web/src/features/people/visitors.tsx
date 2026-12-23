import { getFormatter, getTranslations } from 'next-intl/server';
import { settingsLink } from '@/features/settings/links.ts';
import { profiles } from '@/server/profiles.ts';
import { fullName, profileLink } from './names.ts';
import { cardsOf } from './person.ts';
import styles from './visitors.module.css';

/**
 * "Visualizações de seu perfil" and "Seus visitantes recentes", made once a day by Perfil.
 * The numbers and their order are those of the capture of August 2007.
 */
export async function Visitors({ ownerId }: { ownerId: string }) {
  const [t, format] = await Promise.all([getTranslations('Visitors'), getFormatter()]);
  const recent = await profiles()
    .getVisitors({ ownerId })
    .catch(() => undefined);
  if (!recent) return null;
  const { views, viewsLastWeek, viewsYesterday, countedSince } = recent;
  const cards = await cardsOf(recent.visitorIds);
  return (
    <div className={styles.visitors}>
      <p>
        <b>{t('views')}</b>{' '}
        {countedSince &&
          t('counts', {
            month: format.dateTime(countedSince, { month: 'short' }),
            year: format.dateTime(countedSince, { year: 'numeric' }),
            total: views,
            lastWeek: viewsLastWeek,
            yesterday: viewsYesterday,
          })}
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
