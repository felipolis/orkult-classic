import { AlbumKind } from '@orkult/contracts/media';
import { MAX_CAPTION_LENGTH } from '@orkult/contracts/media-rules';
import { Frame, SmallButton, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { pageOf } from '../../../communities/page-nav.tsx';
import { PageLayout } from '../../../page/page-layout.tsx';
import { requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { editPhotos } from '../../../photos/actions.ts';
import { AlbumPager, lastAlbumPage } from '../../../photos/album-pager.tsx';
import { albumTitleOf } from '../../../photos/album-title.ts';
import { albumLink, editPhotosLink, photosLink } from '../../../photos/links.ts';
import { Thumb } from '../../../photos/thumb.tsx';
import { unlessInvalid } from '../../../server/connect.ts';
import { media } from '../../../server/media.ts';
import styles from './photos.module.css';

type EditPhotosPageProps = { searchParams: Promise<{ aid?: string; page?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Album'))('editAll') };
}

/** "editar todas as fotos" (dez/2008): the captions of a page of one's own album, and its cover. */
export default async function EditPhotosPage({ searchParams }: EditPhotosPageProps) {
  const params = await searchParams;
  const page = pageOf(params.page);
  const { account, profile } = await requirePerson();
  const ownerId = account.userId;
  const { album, photos, total } = await unlessInvalid(
    media().getAlbum({ albumId: params.aid ?? '', viewerId: ownerId, page }),
    { album: undefined, photos: [], total: 0 },
  );
  if (!album || album.ownerId !== ownerId || album.kind === AlbumKind.ALBUM_KIND_EVENT) notFound();
  if (page > lastAlbumPage(total)) redirect(editPhotosLink(album.id, lastAlbumPage(total)));
  const t = await getTranslations('Album');
  const title = await albumTitleOf(album);
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={photosLink()}>{t('albums')}</a> &gt;{' '}
      <a href={albumLink(album.id)}>{title}</a> &gt; {t('editAll')}
    </>
  );

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame title={t('editAll')} heading="h1" large trail={trail}>
        <div className={styles.pages}>
          <AlbumPager page={page} total={total} link={(to) => editPhotosLink(album.id, to)} />
        </div>
        <form action={editPhotos}>
          <input type="hidden" name="aid" value={album.id} />
          <input type="hidden" name="page" value={page} />
          <ul className={styles.photos}>
            {photos
              .filter((photo) => !photo.processing)
              .map((photo) => (
                <li key={photo.id}>
                  <input type="hidden" name="pid" value={photo.id} />
                  <span className={styles.thumb}>
                    <Thumb
                      files={photo.files}
                      alt={photo.caption}
                      unsafe={photo.unsafe}
                      ownerId={photo.ownerId}
                    />
                  </span>
                  <div className={styles.fields}>
                    <label htmlFor={`caption-${photo.id}`}>{t('caption')}</label>
                    <textarea
                      id={`caption-${photo.id}`}
                      name={`caption:${photo.id}`}
                      defaultValue={photo.caption}
                      maxLength={MAX_CAPTION_LENGTH}
                      rows={2}
                    />
                    <label>
                      <input type="radio" name="cover" value={photo.id} /> {t('useAsCover')}
                    </label>
                  </div>
                </li>
              ))}
          </ul>
          <div className={styles.buttons}>
            <SmallButton>{t('save')}</SmallButton>
            <SmallButtonLink href={albumLink(album.id, undefined, page)}>
              {t('cancel')}
            </SmallButtonLink>
          </div>
        </form>
      </Frame>
    </PageLayout>
  );
}
