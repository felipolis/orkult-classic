import type { GetSummaryResponse } from '@orkult/contracts/media';
import { CollapsibleBox } from '@/components/collapsible-box.tsx';
import { SeeApp } from '@/components/see-app.tsx';
import photosIcon from '@/features/people/icons/photos.png';
import videosIcon from '@/features/people/icons/videos.png';
import { videosLink } from '@/features/videos/links.ts';
import { photoLink, photosLink } from './links.ts';
import styles from './recent-media.module.css';
import { Thumb } from './thumb.tsx';

type RecentMediaProps = {
  summary: GetSummaryResponse;
  title: string;
  /** Whose they are; none for one's own. */
  uid: string | undefined;
};

/** "minhas fotos recentes (13)", two rows of four, with "ver o aplicativo inteiro »" (jun/2008). */
export async function RecentPhotos({ summary, title, uid }: RecentMediaProps) {
  return (
    <CollapsibleBox
      title={title}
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
  );
}

/** "meus vídeos recentes (15)", as the photos. */
export async function RecentVideos({ summary, title, uid }: RecentMediaProps) {
  return (
    <CollapsibleBox
      title={title}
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
  );
}
