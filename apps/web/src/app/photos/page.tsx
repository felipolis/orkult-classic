import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { PageLayout } from '../../page/page-layout.tsx';
import { groupName } from '../../people/group-name.ts';
import { fullName, profileLink } from '../../people/names.ts';
import { pageOwner } from '../../people/owner.ts';
import { relationBetween } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { removeTag } from '../../photos/actions.ts';
import { AlbumForm } from '../../photos/album-form.tsx';
import { albumTitleOf, editable } from '../../photos/album-title.ts';
import { audienceName } from '../../photos/audience.ts';
import { BigButton } from '../../photos/big-button.tsx';
import { choosableOf } from '../../photos/choosable.ts';
import {
  albumLink,
  editAlbumLink,
  newAlbumLink,
  photoLink,
  photosLink,
} from '../../photos/links.ts';
import { Thumb } from '../../photos/thumb.tsx';
import { media } from '../../server/media.ts';
import styles from './photos.module.css';

type PhotosPageProps = {
  searchParams: Promise<{ uid?: string; tab?: string; create?: string }>;
};

export async function generateMetadata({ searchParams }: PhotosPageProps): Promise<Metadata> {
  const t = await getTranslations('Photos');
  const page = await pageOwner((await searchParams).uid);
  if (!page) return { title: (await getTranslations('NotFound'))('title') };
  return { title: page.own ? t('title') : t('theirs', { name: fullName(page.owner.card) }) };
}

/**
 * "Fotos" (out/2008): the albums, the most recently changed first, and the tab "fotos comigo".
 * Only the owner sees who may see each album, and the links to change it.
 */
export default async function PhotosPage({ searchParams }: PhotosPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Photos');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const tab = params.tab === 'of' ? 'of' : 'albums';
  const relation = own ? undefined : await relationBetween(viewerId, ownerId);
  const name = owner.card.firstName;
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      {own ? (
        t('title')
      ) : (
        <>
          <a href={profileLink(ownerId)}>{fullName(owner.card)}</a> &gt; {t('title')}
        </>
      )}
    </>
  );

  return (
    <PageLayout
      signedInAs={person.account.email}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <nav className={styles.tabs} aria-label={t('tabs')}>
          {(['albums', 'of'] as const).map((each) => {
            const label = own ? t(`tab.${each}`) : t(`theirTab.${each}`, { name });
            return each === tab ? (
              <span key={each} className={styles.tab} aria-current="page">
                {label}
              </span>
            ) : (
              <a
                key={each}
                className={styles.otherTab}
                href={photosLink(own ? undefined : ownerId, each === 'of' ? 'of' : undefined)}
              >
                {label}
              </a>
            );
          })}
        </nav>
        {tab === 'albums' ? (
          <Albums
            ownerId={ownerId}
            viewerId={viewerId}
            own={own}
            creating={params.create === '1'}
          />
        ) : (
          <PhotosOf ownerId={ownerId} viewerId={viewerId} own={own} name={fullName(owner.card)} />
        )}
      </Frame>
    </PageLayout>
  );
}

type AlbumsProps = { ownerId: string; viewerId: string; own: boolean; creating: boolean };

async function Albums({ ownerId, viewerId, own, creating }: AlbumsProps) {
  const t = await getTranslations('Photos');
  const format = await getFormatter();
  const [{ albums }, choosable] = await Promise.all([
    media().listAlbums({ ownerId, viewerId }),
    own && creating ? choosableOf(ownerId) : undefined,
  ]);
  const groupsT = await getTranslations('Groups');
  const titles = await Promise.all(albums.map(albumTitleOf));
  const day = (ms: number) =>
    format.dateTime(ms, { day: '2-digit', month: '2-digit', year: '2-digit' });

  return (
    <>
      {own && (
        <div className={styles.create}>
          <BigButton href={newAlbumLink}>{t('createAlbum')}</BigButton>
        </div>
      )}
      {choosable && (
        <AlbumForm
          friends={choosable.cards.map((card) => ({ id: card.userId, name: fullName(card) }))}
          groups={choosable.groups.map((group) => ({
            id: group.groupId,
            name: groupName(groupsT, group),
          }))}
          cancel={photosLink()}
        />
      )}
      <h2 className={styles.heading}>
        {t('albums')} <span className={styles.count}>({albums.length})</span>
      </h2>
      {albums.length === 0 ? (
        <p className={styles.empty}>{own ? t('noneMine') : t('noneTheirs')}</p>
      ) : (
        <ul className={styles.albums}>
          {albums.map((album, index) => (
            <li key={album.id} className={styles.album}>
              <a className={styles.cover} href={albumLink(album.id)}>
                <Thumb
                  files={album.cover}
                  alt={titles[index] ?? ''}
                  unsafe={album.coverUnsafe}
                  ownerId={album.ownerId}
                />
              </a>
              <div className={styles.about}>
                <p>
                  <a className={styles.albumTitle} href={albumLink(album.id)}>
                    {titles[index]}
                  </a>{' '}
                  <span className={styles.photoCount}>
                    ({t('photoCount', { count: album.photoCount })})
                  </span>
                </p>
                {album.description && <p>{album.description}</p>}
                <p className={styles.dates}>
                  {t('created', { day: day(album.createdAt) })} <span aria-hidden>|</span>{' '}
                  {t('updated', { day: day(album.updatedAt) })}
                </p>
                {own && album.audience !== undefined && (
                  <p className={styles.dates}>
                    {t.rich('whoSees', {
                      who: t(`audience.${audienceName(album.audience)}`),
                      b: (chunks) => <b>{chunks}</b>,
                    })}{' '}
                    {editable(album) && <a href={editAlbumLink(album.id)}>{t('change')}</a>}
                  </p>
                )}
                <p className={styles.links}>
                  <a href={albumLink(album.id)}>{t('view')}</a>
                  {own && (
                    <>
                      <span aria-hidden>|</span>
                      <a href={`${albumLink(album.id)}#upload`}>{t('addMore')}</a>
                      {editable(album) && (
                        <>
                          <span aria-hidden>|</span>
                          <a href={editAlbumLink(album.id)}>{t('edit')}</a>
                        </>
                      )}
                      <span aria-hidden>|</span>
                      <a href={`${editAlbumLink(album.id)}&confirm=delete`}>{t('delete')}</a>
                    </>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

type PhotosOfProps = { ownerId: string; viewerId: string; own: boolean; name: string };

/** "fotos comigo" (out/2008): the photos the person is tagged in, three a row. */
async function PhotosOf({ ownerId, viewerId, own, name }: PhotosOfProps) {
  const t = await getTranslations('Photos');
  const { photos } = await media().listPhotosOf({ personId: ownerId, viewerId });
  return (
    <>
      <h2 className={styles.heading}>
        {t('photosWith', { name })}{' '}
        <span className={styles.count}>({t('photoCount', { count: photos.length })})</span>
      </h2>
      {photos.length === 0 ? (
        <p className={styles.empty}>{own ? t('noneOfMe') : t('noneOf')}</p>
      ) : (
        <ul className={styles.grid}>
          {photos.map((photo) => (
            <li key={photo.id}>
              <a className={styles.framed} href={photoLink(photo.id)}>
                <Thumb
                  files={photo.files}
                  alt={photo.caption || t('untitled')}
                  unsafe={photo.unsafe}
                  ownerId={photo.ownerId}
                />
              </a>
              {own && (
                <form action={removeTag}>
                  <input type="hidden" name="pid" value={photo.id} />
                  <input type="hidden" name="person" value={ownerId} />
                  <input type="hidden" name="back" value="of" />
                  <SmallButton>{t('removeTag')}</SmallButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
