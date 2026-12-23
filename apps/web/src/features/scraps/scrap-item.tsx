import { SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { OpenChat } from '@/features/chat/open-chat.tsx';
import { chatPersonOf } from '@/features/chat/presence.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { ConversationButton } from './conversation.tsx';
import { ReplyBox } from './reply-box.tsx';
import styles from './scrap-item.module.css';
import { ScrapPhoto } from './scrap-photo.tsx';
import { ScrapTime } from './scrap-time.tsx';
import type { ScrapView } from './scrap-view.ts';
import { DELETE_FORM } from './selecting.tsx';

type ScrapItemProps = {
  scrap: ScrapView;
  viewerId: string;
  /** One's own page: the scraps can be chosen to delete, and answered. */
  own: boolean;
  /** The author is on line for the viewer: the answer can be a chat. */
  chats: boolean;
};

/** A scrap of the list: the box to choose it, the photo, "Nome:", the text, when, and what to do. */
export async function ScrapItem({ scrap, viewerId, own, chats }: ScrapItemProps) {
  const t = await getTranslations('Scraps');
  const { author } = scrap;
  const name = fullName(author);
  const answerable = own && author.userId !== scrap.ownerId;
  return (
    <li className={styles.scrap}>
      <span className={styles.check}>
        {own && (
          <input
            type="checkbox"
            name="scrap"
            value={scrap.id}
            form={DELETE_FORM}
            aria-label={t('selectOne', { name })}
          />
        )}
      </span>
      <a className={styles.photo} href={profileLink(author.userId)}>
        <PersonPhoto card={author} size="mini" />
      </a>
      <div className={styles.body}>
        <a className={styles.name} href={profileLink(author.userId)}>
          {name}
        </a>
        :
        <FormattedHtml html={scrap.html} />
        {scrap.photo && <ScrapPhoto photo={scrap.photo} />}
      </div>
      <div className={styles.side}>
        <ScrapTime sentAt={scrap.sentAt} />
        {scrap.deletable && (
          <SmallButton form={DELETE_FORM} name="only" value={scrap.id}>
            {t('delete')}
          </SmallButton>
        )}
      </div>
      {(answerable || scrap.inConversation) && (
        <div className={styles.actions}>
          {answerable && (
            <ReplyBox
              scrapId={scrap.id}
              authorId={author.userId}
              authorFirstName={author.firstName}
            />
          )}
          {answerable && chats && (
            <OpenChat person={chatPersonOf(author)} label={t('replyWithChat')} />
          )}
          {scrap.inConversation && <ConversationButton rootId={scrap.rootId} viewerId={viewerId} />}
        </div>
      )}
    </li>
  );
}
