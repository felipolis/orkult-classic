import { type Language, languages } from '@orkult/contracts/account-rules';
import type { Page } from '@orkult/contracts/profiles';
import { FormRows, SmallButton } from '@orkult/ui';
import { getLocale, getTranslations } from 'next-intl/server';
import { myAppsLink } from '@/features/apps/links.ts';
import { saveGeneralSettings } from './actions.ts';
import { deleteAccountLink } from './links.ts';
import styles from './settings.module.css';

/** Each language is named in itself, as on the footer. */
const LANGUAGE_NAMES: Record<Language, string> = {
  'pt-BR': 'Português (Brasil)',
  en: 'English',
};

type GeneralSettingsProps = { safetyFilter: boolean; page: Page | undefined };

/**
 * "geral": the language at the top (March 2008), the birthdays on the home page and the boxes of
 * the profile, the safety filter (late 2008) and the link to delete the account. The low-bandwidth version is left out.
 */
export async function GeneralSettings({ safetyFilter, page }: GeneralSettingsProps) {
  const t = await getTranslations('Settings');
  const current = await getLocale();
  return (
    <form action={saveGeneralSettings} className={styles.form}>
      <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>
        <fieldset className={styles.group}>
          <legend>{t('language')}</legend>
          <div className={styles.choice}>
            <label htmlFor="language">{t('languageOfSite')}</label>
            <select id="language" name="language" defaultValue={current}>
              {languages.map((language) => (
                <option key={language} value={language} lang={language}>
                  {LANGUAGE_NAMES[language]}
                </option>
              ))}
            </select>
          </div>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('homePage')}</legend>
          <label>
            <input
              type="checkbox"
              name="birthdays"
              defaultChecked={page?.ownBirthdayReminders ?? true}
            />
            {t('birthdayReminders')}
          </label>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('onMyProfile')}</legend>
          <label>
            <input type="checkbox" name="photos" defaultChecked={page?.showsPhotos ?? true} />
            {t('showPhotos')}
          </label>
          <label>
            <input type="checkbox" name="videos" defaultChecked={page?.showsVideos ?? true} />
            {t('showVideos')}
          </label>
          <p className={styles.hint}>
            {t('dragHint')} <a href={myAppsLink}>{t('appsOnProfile')}</a>
          </p>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('safetyFilter')}</legend>
          <label>
            <input type="radio" name="filter" value="on" defaultChecked={safetyFilter} />
            {t('filterOn')}
          </label>
          <label>
            <input type="radio" name="filter" value="off" defaultChecked={!safetyFilter} />
            {t('filterOff')}
          </label>
          <p className={styles.hint}>{t('filterHint')}</p>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('account')}</legend>
          <p>
            <a href={deleteAccountLink()}>{t('deleteAccount')}</a>
          </p>
        </fieldset>
      </FormRows>
    </form>
  );
}
