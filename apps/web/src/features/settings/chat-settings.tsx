import { Audience } from '@orkult/contracts/chat';
import { FormRows, LinkButton, SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { chat } from '@/server/chat.ts';
import { changeChatList, saveChatSettings } from './actions.ts';
import lists from './chat-settings.module.css';
import styles from './settings.module.css';

/**
 * "bate-papo": who sees when the person is on line, and the chat list, which Orkut made by
 * itself and anyone could change.
 */
export async function ChatSettings({ userId }: { userId: string }) {
  const t = await getTranslations('Settings');
  const [{ audience }, { onList, offList }] = await Promise.all([
    chat().getChatSettings({ userId }),
    chat().listChatFriends({ userId }),
  ]);
  const cards = new Map(
    (await cardsOf([...onList, ...offList])).map((card) => [card.userId, card]),
  );
  const people = (ids: string[]) => ids.flatMap((id) => cards.get(id) ?? []);

  return (
    <>
      <form action={saveChatSettings} className={styles.form}>
        <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>
          <fieldset className={styles.group}>
            <legend>{t('chatWhoSees')}</legend>
            <label>
              <input
                type="radio"
                name="audience"
                value="list"
                defaultChecked={audience !== Audience.AUDIENCE_ALL_FRIENDS}
              />
              {t('chatAudienceList')}
            </label>
            <label>
              <input
                type="radio"
                name="audience"
                value="all"
                defaultChecked={audience === Audience.AUDIENCE_ALL_FRIENDS}
              />
              {t('chatAudienceAll')}
            </label>
            <p className={styles.hint}>{t('chatListHint')}</p>
          </fieldset>
        </FormRows>
      </form>
      <div className={lists.lists}>
        {(
          [
            ['on', onList],
            ['off', offList],
          ] as const
        ).map(([side, ids]) => (
          <section key={side} className={lists.list}>
            <h2>{t(side === 'on' ? 'chatOnList' : 'chatOffList', { count: ids.length })}</h2>
            {ids.length === 0 ? (
              <p className={lists.empty}>{t(side === 'on' ? 'chatOnEmpty' : 'chatOffEmpty')}</p>
            ) : (
              <ul>
                {people(ids).map((card) => (
                  <li key={card.userId}>
                    <a href={profileLink(card.userId)}>{fullName(card)}</a>
                    <form action={changeChatList}>
                      <input type="hidden" name="uid" value={card.userId} />
                      <input type="hidden" name="list" value={side === 'on' ? 'off' : 'on'} />
                      <LinkButton>{t(side === 'on' ? 'chatRemove' : 'chatAdd')}</LinkButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
