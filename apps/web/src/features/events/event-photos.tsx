import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { albumLink, photoLink } from '@/features/photos/links.ts';
import { Thumb } from '@/features/photos/thumb.tsx';
import { UploadForm } from '@/features/photos/upload-form.tsx';
import { media } from '@/server/media.ts';
import styles from './event-photos.module.css';
import { eventLink } from './links.ts';

/** As many as fit the box of 2008 in a row. */
const SHOWN = 4;

type EventPhotosProps = {
  eventId: string;
  viewerId: string;
  /** The owner and whoever is going. */
  mayAdd: boolean;
  /** "enviar fotos" was clicked: the form opens in the box. */
  uploading: boolean;
};

/**
 * "fotos do evento" (nov/2008): the newest photos, each with the name of whoever sent it,
 * "enviar fotos" and "ver todas" under the line. The album is made with the first photo.
 */
export async function EventPhotos({ eventId, viewerId, mayAdd, uploading }: EventPhotosProps) {
  const t = await getTranslations('EventPhotos');
  const { album, photos } = await media().getEventAlbum({
    viewerId,
    eventId,
    photoCount: SHOWN,
  });
  const ready = photos.filter((photo) => !photo.processing);
  const cards = await cardsOf([...new Set(ready.map(({ ownerId }) => ownerId))]);
  const cardOf = new Map(cards.map((card) => [card.userId, card]));
  const footer = (mayAdd || album) && (
    <>
      {mayAdd && <a href={`${eventLink(eventId)}&upload=1#upload`}>{t('upload')}</a>}
      {album && (
        <a className={styles.all} href={albumLink(album.id)}>
          {t('seeAll')}
        </a>
      )}
    </>
  );

  return (
    <Frame title={t('title')} footer={footer || undefined}>
      {ready.length === 0 ? (
        <p className={styles.empty}>{t(mayAdd ? 'noneYetAdd' : 'noneYet')}</p>
      ) : (
        <ul className={styles.photos}>
          {ready.map((photo) => {
            const sender = cardOf.get(photo.ownerId);
            return (
              <li key={photo.id}>
                <a className={styles.framed} href={photoLink(photo.id)}>
                  <Thumb
                    files={photo.files}
                    alt={photo.caption || t('title')}
                    unsafe={photo.unsafe}
                    ownerId={photo.ownerId}
                  />
                </a>
                {sender && <a href={profileLink(sender.userId)}>{fullName(sender)}</a>}
              </li>
            );
          })}
        </ul>
      )}
      {mayAdd && uploading && <UploadForm into={{ eventId }} />}
    </Frame>
  );
}
