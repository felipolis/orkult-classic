import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { ScrapTime } from '@/features/scraps/scrap-time.tsx';
import { media } from '@/server/media.ts';
import { photoLink, photosLink } from './links.ts';
import styles from './photo-comments-box.module.css';

/** "the latest 5 comments on your photos", on the home (Help 93142, June 2008). */
export async function PhotoCommentsBox({ userId }: { userId: string }) {
  const { comments } = await media()
    .latestComments({ ownerId: userId })
    .catch(() => ({ comments: [] }));
  if (comments.length === 0) return null;
  const t = await getTranslations('PhotoComments');
  const authorIds = comments.flatMap(({ comment }) => comment?.authorId ?? []);
  const cards = new Map(
    (await cardsOf([...new Set(authorIds)])).map((card) => [card.userId, card]),
  );

  return (
    <Frame title={t('title')} footer={<a href={photosLink()}>{t('seePhotos')}</a>}>
      <ul className={styles.comments}>
        {comments.map(({ comment, photoId }) => {
          const card = comment && cards.get(comment.authorId);
          if (!card) return null;
          return (
            <li key={comment.id}>
              <a href={profileLink(card.userId)}>
                <PersonPhoto card={card} size="mini" />
              </a>
              <div className={styles.text}>
                <a href={profileLink(card.userId)}>{fullName(card)}</a>:{' '}
                <FormattedHtml inline html={comment.html} />
              </div>
              <div className={styles.side}>
                <ScrapTime sentAt={comment.writtenAt} />
                <a href={photoLink(photoId)}>{t('seePhoto')}</a>
              </div>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}
