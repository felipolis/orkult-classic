import { VideosAudience } from '@orkult/contracts/media';
import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../page/page-layout.tsx';
import { fullName, profileLink } from '../../people/names.ts';
import { pageOwner } from '../../people/owner.ts';
import { relationBetween } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { media } from '../../server/media.ts';
import { removeVideo, setVideosAudience } from '../../videos/actions.ts';
import { videosLink } from '../../videos/links.ts';
import { AddVideoForm, EditVideoForm } from '../../videos/video-forms.tsx';
import { YouTubePlayer } from '../../videos/youtube-player.tsx';
import styles from './videos.module.css';

type VideosPageProps = { searchParams: Promise<{ uid?: string; v?: string; edit?: string }> };

export async function generateMetadata({ searchParams }: VideosPageProps): Promise<Metadata> {
  const t = await getTranslations('Videos');
  const page = await pageOwner((await searchParams).uid);
  if (!page) return { title: (await getTranslations('NotFound'))('title') };
  return { title: page.own ? t('title') : t('theirs', { name: fullName(page.owner.card) }) };
}

const AUDIENCE_NAMES = {
  [VideosAudience.VIDEOS_AUDIENCE_FRIENDS]: 'friends',
  [VideosAudience.VIDEOS_AUDIENCE_FRIENDS_OF_FRIENDS]: 'friendsOfFriends',
  [VideosAudience.VIDEOS_AUDIENCE_EVERYONE]: 'everyone',
} as const satisfies Partial<Record<VideosAudience, string>>;

/**
 * Favorite videos (fev/2007): the one chosen plays at the top, the others listed under it. The
 * owner pastes the address of a YouTube video, changes its title and description, and chooses
 * who sees them all.
 */
export default async function VideosPage({ searchParams }: VideosPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Videos');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const [{ videos, audience }, relation] = await Promise.all([
    media().listVideos({ ownerId, viewerId }),
    own ? undefined : relationBetween(viewerId, ownerId),
  ]);
  const playing = videos.find(({ id }) => id === params.v) ?? videos[0];
  const editing = own && params.edit === '1';
  const chosenAudience =
    audience !== undefined && audience in AUDIENCE_NAMES
      ? AUDIENCE_NAMES[audience as keyof typeof AUDIENCE_NAMES]
      : 'friends';
  const title = own ? t('title') : t('theirs', { name: fullName(owner.card) });
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      {own ? (
        t('title')
      ) : (
        <>
          <a href={profileLink(ownerId)}>{fullName(owner.card)}</a> &gt; {t('videos')}
        </>
      )}
    </>
  );

  return (
    <PageLayout
      signedInAs={person.account.email}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame title={`${title} (${videos.length})`} heading="h1" large trail={trail}>
        {own && <AddVideoForm />}
        {playing ? (
          <section className={styles.playing} aria-label={playing.title}>
            <YouTubePlayer youtubeId={playing.youtubeId} title={playing.title} />
            {editing ? (
              <EditVideoForm video={playing} />
            ) : (
              <div className={styles.about}>
                <h2>{playing.title}</h2>
                {playing.description && <p>{playing.description}</p>}
                {own && (
                  <div className={styles.buttons}>
                    <a href={`${videosLink(undefined, playing.id)}&edit=1`}>{t('edit')}</a>
                    <form action={removeVideo}>
                      <input type="hidden" name="id" value={playing.id} />
                      <SmallButton>{t('remove')}</SmallButton>
                    </form>
                  </div>
                )}
              </div>
            )}
          </section>
        ) : (
          <p className={styles.empty}>
            {own ? t('noneMine') : t('noneTheirs', { name: owner.card.firstName })}
          </p>
        )}
        {videos.length > 1 && (
          <ul className={styles.list}>
            {videos.map((video) => (
              <li key={video.id} aria-current={video.id === playing?.id ? 'true' : undefined}>
                <a href={videosLink(own ? undefined : ownerId, video.id)}>
                  {/* biome-ignore lint/performance/noImgElement: YouTube's own still, already sized. */}
                  <img
                    src={`https://i.ytimg.com/vi/${video.youtubeId}/default.jpg`}
                    alt=""
                    width={120}
                    height={90}
                  />
                  <span>{video.title}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {own && (
          <form className={styles.audience} action={setVideosAudience}>
            <label htmlFor="videos-audience">{t('whoSees')}</label>
            <select id="videos-audience" name="audience" defaultValue={chosenAudience}>
              <option value="friends">{t('audience.friends')}</option>
              <option value="friendsOfFriends">{t('audience.friendsOfFriends')}</option>
              <option value="everyone">{t('audience.everyone')}</option>
            </select>
            <SmallButton>{t('save')}</SmallButton>
          </form>
        )}
      </Frame>
    </PageLayout>
  );
}
