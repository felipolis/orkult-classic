import type { Card as CommunityCard } from '@orkult/contracts/communities';
import type { Heading } from '@orkult/contracts/messages';
import type { Card } from '@orkult/contracts/profiles';
import { getTranslations } from 'next-intl/server';
import { communityLink } from '@/features/communities/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { ScrapTime } from '@/features/scraps/scrap-time.tsx';
import { communities } from '@/server/communities.ts';
import type { FolderKey } from './folder-key.ts';
import { messageLink } from './links.ts';
import styles from './message-list.module.css';
import { noticeKindOf } from './notice.ts';
import { MESSAGES_FORM } from './selecting.tsx';

type MessageListProps = { headings: Heading[]; folder: FolderKey };

/**
 * The lines of a folder: the box to choose one, who it is from (whom it went to, in the sent
 * ones), the subject, and when. Unread ones stand out in bold.
 */
export async function MessageList({ headings, folder }: MessageListProps) {
  const t = await getTranslations('Messages');
  const peopleIds = new Set(
    headings.flatMap((heading) => (folder === 'sent' ? heading.toIds : [heading.senderId])),
  );
  const communityIds = new Set(headings.flatMap(({ communityId }) => communityId ?? []));
  const [people, groups] = await Promise.all([
    cardsOf([...peopleIds]),
    communityIds.size
      ? communities()
          .getCards({ communityIds: [...communityIds] })
          .then(({ cards }) => cards)
      : ([] as CommunityCard[]),
  ]);
  const personOf = new Map(people.map((card) => [card.userId, card]));
  const communityOf = new Map(groups.map((card) => [card.id, card]));

  return (
    <table className={styles.list}>
      <thead>
        <tr>
          <th className={styles.check}>
            <span className={styles.hidden}>{t('choose')}</span>
          </th>
          <th className={styles.who}>{t(folder === 'sent' ? 'to' : 'from')}</th>
          <th>{t('subject')}</th>
          <th className={styles.when}>{t('date')}</th>
        </tr>
      </thead>
      <tbody>
        {headings.map((heading) => {
          const kind = noticeKindOf(heading.notice);
          const sender = personOf.get(heading.senderId);
          const subject = kind
            ? t(`notice.${kind}.subject`, {
                name: sender ? fullName(sender) : t('someone'),
                title: heading.notice?.detail ?? '',
              })
            : heading.subject || t('noSubject');
          const community = heading.communityId ? communityOf.get(heading.communityId) : undefined;
          return (
            <tr key={heading.id} className={heading.read ? undefined : styles.unread}>
              <td className={styles.check}>
                <input
                  type="checkbox"
                  name="message"
                  value={heading.id}
                  form={MESSAGES_FORM}
                  aria-label={t('selectOne', { subject })}
                />
              </td>
              <td className={styles.who}>
                {folder === 'sent' ? (
                  <Recipients heading={heading} personOf={personOf} community={community} />
                ) : (
                  <Sender card={sender} />
                )}
              </td>
              <td>
                <a href={messageLink(heading.id)}>{subject}</a>
                {community && folder !== 'sent' && (
                  <span className={styles.via}> {t('viaCommunity', { name: community.name })}</span>
                )}
              </td>
              <td className={styles.when}>
                <ScrapTime sentAt={heading.sentAt} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Someone who left Orkult has no card: the line says so. */
async function Sender({ card }: { card: Card | undefined }) {
  const t = await getTranslations('Messages');
  if (!card) return <span className={styles.gone}>{t('gone')}</span>;
  return (
    <a className={styles.person} href={profileLink(card.userId)}>
      <PersonPhoto card={card} size="mini" />
      {fullName(card)}
    </a>
  );
}

async function Recipients({
  heading,
  personOf,
  community,
}: {
  heading: Heading;
  personOf: Map<string, Card>;
  community: CommunityCard | undefined;
}) {
  const t = await getTranslations('Messages');
  if (heading.communityId) {
    return community ? (
      <a href={communityLink(community.id)}>{t('membersOf', { name: community.name })}</a>
    ) : (
      <span className={styles.gone}>{t('communityGone')}</span>
    );
  }
  const named = heading.toIds.flatMap((id) => personOf.get(id) ?? []);
  const first = named[0];
  if (!first) return <span className={styles.gone}>{t('gone')}</span>;
  const others = heading.toCount - 1;
  return (
    <>
      <a className={styles.person} href={profileLink(first.userId)}>
        <PersonPhoto card={first} size="mini" />
        {fullName(first)}
      </a>
      {others > 0 && <span className={styles.more}>{t('andOthers', { count: others })}</span>}
    </>
  );
}
