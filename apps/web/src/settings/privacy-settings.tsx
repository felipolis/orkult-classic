import type { Audience } from '@orkult/contracts/profiles';
import { FormRows, SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { media } from '../server/media.ts';
import { notifications } from '../server/notifications.ts';
import { profiles } from '../server/profiles.ts';
import { scraps } from '../server/scraps.ts';
import { myUpdatesLink } from '../updates/links.ts';
import { savePrivacySettings } from './actions.ts';
import { FEEDS_AUDIENCE, REACH, reachNamed, VIDEOS_AUDIENCE } from './reach.ts';
import { ReachSelect } from './reach-select.tsx';
import styles from './settings.module.css';

type PrivacySettingsProps = { userId: string; feedsAudience: Audience | undefined };

/**
 * "privacidade" (October 2008): a select beside each feature, then tagging, the profile visits
 * and the updates. Each choice is kept by the service that owns the feature.
 */
export async function PrivacySettings({ userId, feedsAudience }: PrivacySettingsProps) {
  const t = await getTranslations('Settings');
  const [updates, scrapbook, photos, videos, visitors] = await Promise.all([
    notifications().getSettings({ userId }),
    scraps().getPrivacy({ userId }),
    media().getPhotoSettings({ userId }),
    media().listVideos({ ownerId: userId, viewerId: userId }),
    profiles().getVisitors({ ownerId: userId }),
  ]);
  const scrapsChoice = (chosen: number | undefined) => reachNamed(REACH, chosen, 'everyone');
  const hideMine = updates.settings?.hideMyUpdates;

  return (
    <form action={savePrivacySettings} className={styles.form}>
      <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>
        <fieldset className={styles.group}>
          <legend>{t('whoCan')}</legend>
          <ReachSelect
            name="scrapWriters"
            label={t('scrapWriters')}
            chosen={scrapsChoice(scrapbook.privacy?.writers)}
          />
          <ReachSelect
            name="scrapReaders"
            label={t('scrapReaders')}
            chosen={scrapsChoice(scrapbook.privacy?.readers)}
          />
          <ReachSelect
            name="testimonialReaders"
            label={t('testimonialReaders')}
            chosen={scrapsChoice(scrapbook.privacy?.testimonialReaders)}
          />
          <ReachSelect
            name="photoCommenters"
            label={t('photoCommenters')}
            chosen={reachNamed(REACH, photos.settings?.commenters, 'friends')}
          />
          <ReachSelect
            name="videoViewers"
            label={t('videoViewers')}
            chosen={reachNamed(VIDEOS_AUDIENCE, videos.audience, 'friends')}
          />
          <ReachSelect
            name="feedReaders"
            label={t('feedReaders')}
            chosen={reachNamed(FEEDS_AUDIENCE, feedsAudience, 'friends')}
          />
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('photoTags')}</legend>
          <label>
            <input
              type="checkbox"
              name="noTags"
              value="on"
              defaultChecked={photos.settings?.taggable === false}
            />
            {t('noTags')}
          </label>
          <p className={styles.hint}>{t('noTagsHint')}</p>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('visits')}</legend>
          <label>
            <input
              type="checkbox"
              name="hideVisits"
              value="on"
              defaultChecked={visitors.hidesVisits}
            />
            {t('hideVisits')}
          </label>
          <p className={styles.hint}>{t('hideVisitsHint')}</p>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('myUpdates')}</legend>
          <p>{t('whatFriendsSee')}</p>
          <label>
            <input type="radio" name="mine" value="show" defaultChecked={!hideMine} />
            {t('showMine')}
          </label>
          <label>
            <input type="radio" name="mine" value="hide" defaultChecked={hideMine} />
            {t('hideMine')}
          </label>
          <p className={styles.hint}>
            {t('hideMineHint')} <a href={myUpdatesLink()}>{t('seeMine')}</a>
          </p>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('friendsUpdates')}</legend>
          <label>
            <input
              type="checkbox"
              name="friends"
              value="hide"
              defaultChecked={updates.settings?.hideFriendsUpdates}
            />
            {t('hideFriends')}
          </label>
        </fieldset>
      </FormRows>
    </form>
  );
}
