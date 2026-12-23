import { Frame, SmallButton, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { groupName } from '@/features/friends/group-name.ts';
import { fullName } from '@/features/people/names.ts';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { deleteAlbum } from '@/features/photos/actions.ts';
import { AlbumForm } from '@/features/photos/albums/album-form.tsx';
import { albumTitleOf, editable } from '@/features/photos/albums/album-title.ts';
import { audienceName } from '@/features/photos/albums/audience.ts';
import { choosableOf } from '@/features/photos/choosable.ts';
import { albumLink, photosLink } from '@/features/photos/links.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { media } from '@/server/media.ts';
import styles from './edit.module.css';

type EditAlbumPageProps = { searchParams: Promise<{ aid?: string; confirm?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Album'))('editTitle') };
}

/** "Editar álbum" and "Excluir álbum", only for its owner. Deleting asks first. */
export default async function EditAlbumPage({ searchParams }: EditAlbumPageProps) {
  const { aid = '', confirm } = await searchParams;
  const { account, profile } = await requirePerson();
  const ownerId = account.userId;
  const { album } = await unlessInvalid(media().getAlbum({ albumId: aid, viewerId: ownerId }), {
    album: undefined,
  });
  if (!album || album.ownerId !== ownerId) notFound();
  // The album of scraps may go, but keeps its title and stays seen by everyone.
  if (confirm !== 'delete' && !editable(album)) notFound();
  const t = await getTranslations('Album');
  const title = await albumTitleOf(album);
  const groupsT = await getTranslations('Groups');
  const { cards, groups } = await choosableOf(ownerId);
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={photosLink()}>{t('albums')}</a> &gt;{' '}
      <a href={albumLink(album.id)}>{title}</a> &gt; {t('editTitle')}
    </>
  );

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('editTitle')} heading="h1" large trail={trail}>
        {confirm === 'delete' ? (
          <form className={styles.confirm} action={deleteAlbum}>
            <input type="hidden" name="aid" value={album.id} />
            <p>
              {t.rich('confirmDelete', {
                title,
                count: album.photoCount,
                b: (chunks) => <b>{chunks}</b>,
              })}
            </p>
            <div className={styles.buttons}>
              <SmallButton>{t('deleteAlbum')}</SmallButton>
              <SmallButtonLink href={photosLink()}>{t('cancel')}</SmallButtonLink>
            </div>
          </form>
        ) : (
          <AlbumForm
            album={{
              id: album.id,
              title: album.title,
              description: album.description,
              audience: audienceName(album.audience),
              chosenIds: album.chosenIds,
            }}
            friends={cards.map((card) => ({ id: card.userId, name: fullName(card) }))}
            groups={groups.map((group) => ({ id: group.groupId, name: groupName(groupsT, group) }))}
            cancel={albumLink(album.id)}
          />
        )}
      </Frame>
    </PageLayout>
  );
}
