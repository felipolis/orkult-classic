import type { FriendRequest, Group } from '@orkult/contracts/friends';
import { Frame, SmallButton, SmallButtonLink } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { ReportRequest } from '@/features/spam/report-request.tsx';
import { answerRequest } from './actions.ts';
import { groupName } from './group-name.ts';
import styles from './requests-box.module.css';

/** As in 2008, the first ten wait at the top of the home page; the others come after those. */
const REQUESTS_SHOWN = 10;

type RequestsBoxProps = { requests: FriendRequest[]; groups: Group[] };

/** "novos pedidos de amizade (1)": who asked, the groups to put them in, and yes or no. */
export async function RequestsBox({ requests, groups }: RequestsBoxProps) {
  const t = await getTranslations('RequestsBox');
  const tGroups = await getTranslations('Groups');
  const shown = requests.slice(0, REQUESTS_SHOWN);
  const cards = new Map(
    (await cardsOf(shown.map((request) => request.fromUserId))).map((card) => [card.userId, card]),
  );
  // Someone who just left still has a request until Amigos hears of it: not shown, not counted.
  const gone = shown.filter((request) => !cards.has(request.fromUserId)).length;
  const title = (
    <>
      {t('title')} <span className={styles.count}>({requests.length - gone})</span>
    </>
  );

  return (
    <Frame title={title}>
      {shown.map(({ fromUserId, message }) => {
        const card = cards.get(fromUserId);
        if (!card) return null;
        return (
          <form
            key={fromUserId}
            className={styles.request}
            action={answerRequest}
            aria-label={fullName(card)}
          >
            <input type="hidden" name="uid" value={fromUserId} />
            <a href={profileLink(fromUserId)}>
              <PersonPhoto card={card} size="small" />
            </a>
            <div className={styles.body}>
              <a href={profileLink(fromUserId)}>{fullName(card)}</a>
              {message && <p className={styles.message}>{message}</p>}
              <fieldset className={styles.groups}>
                <legend>{t('organize')}</legend>
                {groups.map((group) => (
                  <label key={group.groupId}>
                    <input type="checkbox" name="group" value={group.groupId} />
                    {groupName(tGroups, group)}
                  </label>
                ))}
              </fieldset>
              <div className={styles.groupLinks}>
                <SmallButtonLink href="/friends/groups">{t('newGroup')}</SmallButtonLink>
                <a className={styles.manage} href="/friends/groups">
                  {t('manageGroups')}
                </a>
              </div>
              <p className={styles.question}>{t('question', { name: card.firstName })}</p>
              <div className={styles.answers}>
                <SmallButton name="accept" value="yes">
                  {t('yes')}
                </SmallButton>
                <SmallButton name="accept" value="no">
                  {t('no')}
                </SmallButton>
                <ReportRequest />
              </div>
            </div>
          </form>
        );
      })}
      {requests.length > REQUESTS_SHOWN && <p className={styles.more}>{t('more')}</p>}
    </Frame>
  );
}
