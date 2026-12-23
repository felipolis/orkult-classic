import type { Card } from '@orkult/contracts/profiles';
import { SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { deleteSpam } from '@/features/scraps/actions.ts';
import { ScrapTime } from '@/features/scraps/scrap-time.tsx';
import { viewsOf } from '@/features/scraps/scrap-view.ts';
import { friends } from '@/server/friends.ts';
import { scraps } from '@/server/scraps.ts';
import { deleteReportedRequests } from './actions.ts';
import styles from './reported.module.css';

/** The scraps "denunciar spam" took from one's page. */
export async function ReportedScraps({ ownerId }: { ownerId: string }) {
  const t = await getTranslations('Spam');
  const { scraps: found } = await scraps().listSpam({ ownerId });
  const views = await viewsOf(found, ownerId);
  if (views.length === 0) return <p className={styles.empty}>{t('empty.scraps')}</p>;
  return (
    <form action={deleteSpam}>
      <ul className={styles.list}>
        {views.map((scrap) => (
          <Reported
            key={scrap.id}
            field="scrap"
            value={scrap.id}
            label={t('selectScrap', { name: fullName(scrap.author) })}
            card={scrap.author}
            when={<ScrapTime sentAt={scrap.sentAt} />}
          >
            <FormattedHtml html={scrap.html} />
          </Reported>
        ))}
      </ul>
      <div className={styles.buttons}>
        <SmallButton>{t('deleteScraps')}</SmallButton>
      </div>
    </form>
  );
}

/** The friend requests reported: whoever asked is not told, and cannot be answered from here. */
export async function ReportedRequests({ userId }: { userId: string }) {
  const t = await getTranslations('Spam');
  const { requests } = await friends().listReportedRequests({ userId });
  const cards = new Map(
    (await cardsOf(requests.map(({ fromUserId }) => fromUserId))).map((card) => [
      card.userId,
      card,
    ]),
  );
  // Someone who just left still has a request until Amigos hears of it.
  const shown = requests.flatMap(({ fromUserId, message }) => {
    const card = cards.get(fromUserId);
    return card ? [{ card, message }] : [];
  });
  if (shown.length === 0) return <p className={styles.empty}>{t('empty.requests')}</p>;
  return (
    <form action={deleteReportedRequests}>
      <ul className={styles.list}>
        {shown.map(({ card, message }) => (
          <Reported
            key={card.userId}
            field="uid"
            value={card.userId}
            label={t('selectRequest', { name: fullName(card) })}
            card={card}
          >
            {message && <p>{message}</p>}
          </Reported>
        ))}
      </ul>
      <div className={styles.buttons}>
        <SmallButton>{t('deleteRequests')}</SmallButton>
      </div>
    </form>
  );
}

type ReportedProps = {
  /** The box that chooses it: its name, its value and what it is called. */
  field: string;
  value: string;
  label: string;
  card: Card;
  when?: ReactNode;
  children: ReactNode;
};

/** A line of the folder: the box, who it came from, what it says and when it came. */
function Reported({ field, value, label, card, when, children }: ReportedProps) {
  return (
    <li className={styles.item}>
      <input type="checkbox" name={field} value={value} aria-label={label} />
      <a href={profileLink(card.userId)}>
        <PersonPhoto card={card} size="mini" />
      </a>
      <div className={styles.body}>
        <a className={styles.name} href={profileLink(card.userId)}>
          {fullName(card)}
        </a>
        {children}
      </div>
      {when}
    </li>
  );
}
