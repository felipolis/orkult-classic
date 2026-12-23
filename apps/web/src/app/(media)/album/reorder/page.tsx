import { AlbumKind } from '@orkult/contracts/media';
import { Frame, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { albumTitleOf } from '@/features/photos/albums/album-title.ts';
import { ReorderPhotos } from '@/features/photos/albums/reorder-photos.tsx';
import { albumLink, photosLink } from '@/features/photos/links.ts';
import { Thumb } from '@/features/photos/thumb.tsx';
import { unlessInvalid } from '@/server/connect.ts';
import { media } from '@/server/media.ts';
import styles from './reorder.module.css';

type ReorderPageProps = { searchParams: Promise<{ aid?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Album'))('reorder') };
}

/** "reordenar fotos" (abr/2008): every photo of one's own album, each dragged to its place. */
export default async function ReorderPage({ searchParams }: ReorderPageProps) {
  const { aid = '' } = await searchParams;
  const { account, profile } = await requirePerson();
  const ownerId = account.userId;
  const { album, photos } = await unlessInvalid(
    media().getAlbum({ albumId: aid, viewerId: ownerId }),
    { album: undefined, photos: [] },
  );
  if (!album || album.ownerId !== ownerId || album.kind === AlbumKind.ALBUM_KIND_EVENT) notFound();
  const t = await getTranslations('Album');
  const title = await albumTitleOf(album);
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={photosLink()}>{t('albums')}</a> &gt;{' '}
      <a href={albumLink(album.id)}>{title}</a> &gt; {t('reorder')}
    </>
  );

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('reorder')} heading="h1" large trail={trail}>
        <p className={styles.how}>{t('reorderHow')}</p>
        <ReorderPhotos
          photos={photos
            .filter((photo) => !photo.processing)
            .map((photo) => ({
              id: photo.id,
              name: photo.caption || title,
              thumb: (
                <Thumb
                  files={photo.files}
                  alt={photo.caption || title}
                  unsafe={photo.unsafe}
                  ownerId={photo.ownerId}
                />
              ),
            }))}
        />
        <div className={styles.back}>
          <SmallButtonLink href={albumLink(album.id)}>{t('backToAlbum')}</SmallButtonLink>
        </div>
      </Frame>
    </PageLayout>
  );
}
