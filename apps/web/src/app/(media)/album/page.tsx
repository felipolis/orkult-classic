import { Frame, SmallButton, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { pageOf } from '@/components/page-nav.tsx';
import { eventOfAlbum } from '@/features/events/event-album.ts';
import { eventLink, eventsLink } from '@/features/events/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { deletePhoto } from '@/features/photos/actions.ts';
import { AlbumPager, lastAlbumPage } from '@/features/photos/albums/album-pager.tsx';
import { albumTitleOf } from '@/features/photos/albums/album-title.ts';
import { BigButton } from '@/features/photos/albums/big-button.tsx';
import { SharedWith } from '@/features/photos/albums/shared-with.tsx';
import {
  albumLink,
  editPhotosLink,
  photoLink,
  photosLink,
  reorderPhotosLink,
  shareAlbumLink,
} from '@/features/photos/links.ts';
import { RefreshWhileProcessing } from '@/features/photos/refresh-while-processing.tsx';
import { Thumb } from '@/features/photos/thumb.tsx';
import { UploadForm } from '@/features/photos/upload-form.tsx';
import { ownerSeenBy, whoViews } from '@/features/photos/viewing.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { media } from '@/server/media.ts';
import styles from './album.module.css';

type AlbumPageProps = { searchParams: Promise<AlbumSearch> };
type AlbumSearch = { aid?: string; k?: string; page?: string };

async function albumOf({ aid, k, page }: AlbumSearch) {
  const { person, viewerId, shareKey } = await whoViews(k);
  const number = pageOf(page);
  const answer = await unlessInvalid(
    media().getAlbum({ albumId: aid ?? '', viewerId, shareKey, page: number }),
    { album: undefined, photos: [], total: 0 },
  );
  return { person, viewerId, shareKey, page: number, ...answer };
}

export async function generateMetadata({ searchParams }: AlbumPageProps): Promise<Metadata> {
  const { album } = await albumOf(await searchParams);
  return {
    title: album ? await albumTitleOf(album) : (await getTranslations('NotFound'))('title'),
  };
}

/**
 * An album (dez/2008): "Graduation! (1 fotos)", "compartilhar álbum" for its owner, and its photos
 * with their captions. Its owner also sends more photos here and sees the ones still being made.
 * Someone with a shared link sees it without signing in, and only it. The album of an event is
 * filled by its guests: each takes away their own photos, and the owner of the event any of them.
 */
export default async function AlbumPage({ searchParams }: AlbumPageProps) {
  const { person, viewerId, shareKey, page, album, photos, total } = await albumOf(
    await searchParams,
  );
  if (!album) notFound();
  // The last photo of the last page was deleted, or the page was typed.
  if (page > lastAlbumPage(total)) redirect(albumLink(album.id, shareKey, lastAlbumPage(total)));
  const t = await getTranslations('Album');
  const title = await albumTitleOf(album);
  const own = viewerId === album.ownerId;
  const event = await eventOfAlbum(album, viewerId);
  const [card] = await cardsOf([album.ownerId]);
  // An event's album is seen from one's own pages, as the event is.
  const side = event
    ? person && { owner: person.profile, relation: undefined }
    : person && (await ownerSeenBy(person, album.ownerId));
  const processing = photos.filter((photo) => photo.processing).length;
  const removes = (ownerId: string) => own || (event !== undefined && viewerId === ownerId);
  const edits = (ownerId: string) => (event ? viewerId === ownerId : own);
  const trail = event ? (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={eventsLink()}>{t('events')}</a> &gt;{' '}
      <a href={eventLink(event.id)}>{event.title}</a> &gt; {title}
    </>
  ) : (
    <>
      {person && (
        <>
          <a href="/home">{t('home')}</a> &gt;{' '}
        </>
      )}
      {!own && card && (
        <>
          {person ? <a href={profileLink(card.userId)}>{fullName(card)}</a> : fullName(card)} &gt;{' '}
        </>
      )}
      {person && (
        <>
          <a href={photosLink(own ? undefined : album.ownerId)}>{t('albums')}</a> &gt;{' '}
        </>
      )}
      {title}
    </>
  );

  return (
    <PageLayout
      signedInAs={person?.account}
      side={side && <PersonColumn owner={side.owner} relation={side.relation} />}
    >
      <Frame
        title={`${title} (${t('photoCount', { count: album.photoCount })})`}
        heading="h1"
        large
        trail={trail}
        tools={own && !event && <SharedWith album={album} />}
      >
        {album.description && <p className={styles.description}>{album.description}</p>}
        {!person && card && (
          <p className={styles.sharedNote}>{t('sharedBy', { name: fullName(card) })}</p>
        )}
        <div className={styles.toolbar}>
          {own && !event && (
            <>
              <BigButton href={shareAlbumLink(album.id)} small>
                {t('share')}
              </BigButton>
              {album.photoCount > 0 && (
                <>
                  <SmallButtonLink href={editPhotosLink(album.id, page)}>
                    {t('editAll')}
                  </SmallButtonLink>
                  <SmallButtonLink href={reorderPhotosLink(album.id)}>
                    {t('reorder')}
                  </SmallButtonLink>
                </>
              )}
            </>
          )}
          <AlbumPager page={page} total={total} link={(to) => albumLink(album.id, shareKey, to)} />
        </div>
        {photos.length === 0 ? (
          <p className={styles.empty}>{own || event?.mayAddPhotos ? t('emptyMine') : t('empty')}</p>
        ) : (
          <ul className={styles.photos}>
            {photos.map((photo) => (
              <li key={photo.id}>
                {photo.processing ? (
                  <span className={styles.processing}>{t('processing')}</span>
                ) : (
                  <a className={styles.framed} href={photoLink(photo.id, shareKey)}>
                    <Thumb
                      files={photo.files}
                      alt={photo.caption || title}
                      unsafe={photo.unsafe}
                      ownerId={photo.ownerId}
                    />
                  </a>
                )}
                {photo.caption && <p className={styles.caption}>{photo.caption}</p>}
                {removes(photo.ownerId) && (
                  <div className={styles.buttons}>
                    {!photo.processing && edits(photo.ownerId) && (
                      <SmallButtonLink href={`${photoLink(photo.id)}&edit=1`}>
                        {t('edit')}
                      </SmallButtonLink>
                    )}
                    <form action={deletePhoto}>
                      <input type="hidden" name="pid" value={photo.id} />
                      <input type="hidden" name="aid" value={album.id} />
                      <SmallButton>{t('delete')}</SmallButton>
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <RefreshWhileProcessing waiting={processing} />
      </Frame>
      {event?.mayAddPhotos ? (
        <Frame title={t('upload')}>
          <UploadForm into={{ eventId: event.id }} />
        </Frame>
      ) : (
        own &&
        !event && (
          <Frame title={t('upload')}>
            <UploadForm into={{ albumId: album.id }} />
          </Frame>
        )
      )}
    </PageLayout>
  );
}
