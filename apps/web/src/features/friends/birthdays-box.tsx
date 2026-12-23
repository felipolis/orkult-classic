import { Frame } from '@orkult/ui';
import { getFormatter, getTranslations } from 'next-intl/server';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { chosenTimeZone } from '@/i18n/time-zone.ts';
import { profiles } from '@/server/profiles.ts';
import styles from './birthdays-box.module.css';

/**
 * "próximos aniversários", as the home of October 2007: a cell for each friend, with the photo,
 * the name and the day. Perfil leaves out whoever keeps the birthday to themselves; the day is
 * today where the person is.
 */
export async function BirthdaysBox({ userId }: { userId: string }) {
  const t = await getTranslations('Birthdays');
  const format = await getFormatter();
  const today = new Intl.DateTimeFormat('en', {
    timeZone: await chosenTimeZone(),
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date());
  const part = (type: 'month' | 'day') => Number(today.find((each) => each.type === type)?.value);
  const { birthdays } = await profiles().upcomingBirthdays({
    viewerId: userId,
    month: part('month'),
    day: part('day'),
  });
  if (birthdays.length === 0) return null;
  const cards = new Map(
    (await cardsOf(birthdays.map(({ userId: id }) => id))).map((card) => [card.userId, card]),
  );

  return (
    <Frame title={t('title')}>
      <ul className={styles.row}>
        {birthdays.map(({ userId: id, month, day }) => {
          const card = cards.get(id);
          if (!card) return null;
          // Any leap year: the 29th of February is a day of it.
          const date = new Date(Date.UTC(2008, month - 1, day));
          return (
            <li key={id} className={styles.cell}>
              <a className={styles.photo} href={profileLink(id)}>
                <PersonPhoto card={card} size="mini" />
              </a>
              <div className={styles.text}>
                <a href={profileLink(id)}>{fullName(card)}</a>
                <span className={styles.day}>
                  {format.dateTime(date, { timeZone: 'UTC', day: 'numeric', month: 'long' })}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}
