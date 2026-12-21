import type { GetSummaryResponse } from '@orkult/contracts/media';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { videosLink } from '../videos/links.ts';
import { photoLink, photosLink } from './links.ts';
import styles from './recent-media.module.css';
import { Thumb } from './thumb.tsx';

type RecentMediaProps = {
  summary: GetSummaryResponse;
  ownerId: string;
  own: boolean;
  firstName: string;
};

/**
 * "minhas fotos recentes (13)", two rows of four, and "meus vídeos recentes (15)" (jun/2008),
 * each with "ver todas" at the bottom. Nothing shows where there is nothing to see.
 */
export async function RecentMedia({ summary, ownerId, own, firstName }: RecentMediaProps) {
  const t = await getTranslations('RecentMedia');
  const uid = own ? undefined : ownerId;
  return (
    <>
      {summary.recentPhotos.length > 0 && (
        <Frame
          title={`${own ? t('myPhotos') : t('theirPhotos', { name: firstName })} (${summary.photoCount})`}
          footer={<a href={photosLink(uid)}>{t('seeAllPhotos')} »</a>}
        >
          <ul className={styles.photos}>
            {summary.recentPhotos.map((photo) => (
              <li key={photo.id}>
                <a href={photoLink(photo.id)}>
                  <Thumb
                    files={photo.files}
                    alt={photo.caption}
                    unsafe={photo.unsafe}
                    ownerId={photo.ownerId}
                  />
                </a>
              </li>
            ))}
          </ul>
        </Frame>
      )}
      {summary.recentVideos.length > 0 && (
        <Frame
          title={`${own ? t('myVideos') : t('theirVideos', { name: firstName })} (${summary.videoCount})`}
          footer={<a href={videosLink(uid)}>{t('seeAllVideos')} »</a>}
        >
          <ul className={styles.videos}>
            {summary.recentVideos.map((video) => (
              <li key={video.id}>
                <a href={videosLink(uid, video.id)}>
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
        </Frame>
      )}
    </>
  );
}
