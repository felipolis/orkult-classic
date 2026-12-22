import type { GetSummaryResponse } from '@orkult/contracts/media';
import { getTranslations } from 'next-intl/server';
import { CollapsibleBox } from '../page/collapsible-box.tsx';
import { SeeApp } from '../page/see-app.tsx';
import photosIcon from '../people/icons/photos.png';
import videosIcon from '../people/icons/videos.png';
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
 * each with "ver o aplicativo inteiro »" at the bottom. Nothing shows where there is nothing to see.
 */
export async function RecentMedia({ summary, ownerId, own, firstName }: RecentMediaProps) {
  const t = await getTranslations('RecentMedia');
  const uid = own ? undefined : ownerId;
  return (
    <>
      {summary.recentPhotos.length > 0 && (
        <CollapsibleBox
          title={own ? t('myPhotos') : t('theirPhotos', { name: firstName })}
          count={summary.photoCount}
          footer={<SeeApp icon={photosIcon} href={photosLink(uid)} />}
        >
          <ul className={styles.row}>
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
        </CollapsibleBox>
      )}
      {summary.recentVideos.length > 0 && (
        <CollapsibleBox
          title={own ? t('myVideos') : t('theirVideos', { name: firstName })}
          count={summary.videoCount}
          footer={<SeeApp icon={videosIcon} href={videosLink(uid)} />}
        >
          <ul className={styles.row}>
            {summary.recentVideos.map((video) => (
              <li key={video.id}>
                <a href={videosLink(uid, video.id)}>
                  {/* biome-ignore lint/performance/noImgElement: YouTube's own still, already sized. */}
                  <img
                    src={`https://i.ytimg.com/vi/${video.youtubeId}/default.jpg`}
                    alt=""
                    width={100}
                    height={75}
                  />
                  <span className={styles.name}>{video.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </CollapsibleBox>
      )}
    </>
  );
}
