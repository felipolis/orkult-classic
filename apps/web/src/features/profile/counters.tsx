import type { GetSummaryResponse } from '@orkult/contracts/media';
import { KARMA_SHOWN_FROM } from '@orkult/contracts/people-rules';
import type { Karma } from '@orkult/contracts/profiles';
import Image, { type StaticImageData } from 'next/image';
import { getTranslations } from 'next-intl/server';
import { messagesLink } from '@/features/messages/links.ts';
import messagesIcon from '@/features/people/icons/messages.png';
import photosIcon from '@/features/people/icons/photos.png';
import scrapsIcon from '@/features/people/icons/scraps.png';
import tagIcon from '@/features/people/icons/tag.png';
import videosIcon from '@/features/people/icons/videos.png';
import { photosLink } from '@/features/photos/links.ts';
import { videosLink } from '@/features/videos/links.ts';
import styles from './counters.module.css';
import cool from './icons/cool.png';
import fan from './icons/fan.png';
import sexy from './icons/sexy.png';
import trusty from './icons/trusty.png';
import { fansLink } from './links.ts';

type CountersProps = {
  ownerId: string;
  /** Absent when Recados did not answer: the profile still shows, without that number. */
  scraps: number | undefined;
  /** Absent when Mídia did not answer: the photos and videos are left out. */
  media: Pick<GetSummaryResponse, 'photoCount' | 'videoCount' | 'photosOfCount'> | undefined;
  fans: number;
  /** Only on the home page: one's messages not read yet; absent when Mensagens did not answer. */
  unreadMessages?: number;
  /** Only on the profile: the home page of 2008 shows no karma. */
  karma?: { shown: Karma | undefined };
};

const KARMA: { key: keyof Karma; icon: StaticImageData }[] = [
  { key: 'trusty', icon: trusty },
  { key: 'cool', icon: cool },
  { key: 'sexy', icon: sexy },
];

/** The row of counters: under "Quem vê meu perfil assim?" and on the home page, as in 2008. */
export async function Counters({
  ownerId,
  scraps,
  media,
  fans,
  unreadMessages,
  karma,
}: CountersProps) {
  const t = await getTranslations('Counters');
  return (
    <ul className={styles.counters}>
      {scraps !== undefined && (
        <li>
          <span className={styles.label}>{t('scraps')}</span>
          <a href={`/scraps?uid=${ownerId}`} className={styles.count}>
            <Image src={scrapsIcon} alt="" width={16} height={16} />
            {scraps}
          </a>
        </li>
      )}
      {media && (
        <>
          <li>
            <span className={styles.label}>{t('photos')}</span>
            <a href={photosLink(ownerId)} className={styles.count}>
              <Image src={photosIcon} alt="" width={16} height={16} />
              {media.photoCount}
            </a>
          </li>
          <li>
            <span className={styles.label}>{t('videos')}</span>
            <a href={videosLink(ownerId)} className={styles.count}>
              <Image src={videosIcon} alt="" width={16} height={16} />
              {media.videoCount}
            </a>
          </li>
        </>
      )}
      <li>
        <span className={styles.label}>{t('fans')}</span>
        <a href={fansLink(ownerId)} className={styles.count}>
          <Image src={fan} alt="" width={16} height={16} />
          {fans}
        </a>
      </li>
      {karma && media && (
        <li>
          <span className={styles.label}>{t('photosOf')}</span>
          <a href={photosLink(ownerId, 'of')} className={styles.count}>
            <Image src={tagIcon} alt="" width={16} height={16} />
            {media.photosOfCount}
          </a>
        </li>
      )}
      {unreadMessages !== undefined && (
        <li>
          <span className={styles.label}>{t('messages')}</span>
          <a href={messagesLink()} className={styles.count}>
            <Image src={messagesIcon} alt="" width={16} height={16} />
            {unreadMessages}
          </a>
        </li>
      )}
      {karma &&
        KARMA.map(({ key, icon }) => (
          <li key={key}>
            <span className={styles.label}>{t(key)}</span>
            <KarmaIcons
              icon={icon}
              percent={karma.shown?.[key]}
              title={
                karma.shown
                  ? t('karmaShown', { percent: karma.shown[key] })
                  : t('karmaHidden', { least: KARMA_SHOWN_FROM })
              }
            />
          </li>
        ))}
    </ul>
  );
}

/**
 * Three icons, coloured as far as the average goes, grey for the rest; all grey until enough
 * friends rated. How partly filled icons looked in 2008 is not known: this is our reading.
 */
function KarmaIcons({
  icon,
  percent,
  title,
}: {
  icon: StaticImageData;
  percent: number | undefined;
  title: string;
}) {
  const icons = [0, 1, 2].map((index) => (
    <Image key={index} src={icon} alt="" width={16} height={16} />
  ));
  return (
    <span className={styles.karma} title={title} role="img" aria-label={title}>
      <span className={styles.empty}>{icons}</span>
      {percent !== undefined && (
        <span className={styles.filled} style={{ width: `${percent}%` }}>
          {icons}
        </span>
      )}
    </span>
  );
}
