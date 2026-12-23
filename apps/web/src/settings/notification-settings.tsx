import { FormRows, SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { notifications } from '../server/notifications.ts';
import { saveEmailSettings } from './actions.ts';
import { emailLabelOf } from './email-labels.ts';
import styles from './settings.module.css';

/** "notificações": for each kind, a box for an e-mail and one for a message on Orkult. */
export async function NotificationSettings({ userId }: { userId: string }) {
  const t = await getTranslations('Settings');
  const { settings } = await notifications().getSettings({ userId });
  return (
    <form action={saveEmailSettings} className={styles.form}>
      <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>
        <fieldset className={styles.group}>
          <legend>{t('tellMeWhen')}</legend>
          <table className={styles.notices}>
            <thead>
              <tr>
                <th scope="col">{t('byEmail')}</th>
                <th scope="col">{t('byMessage')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(settings?.emails ?? []).map(({ kind, wanted, byMessage }) => {
                const label = emailLabelOf(kind);
                if (!label) return null;
                const when = t(`email.${label}`);
                return (
                  <tr key={kind}>
                    <td>
                      <input
                        type="checkbox"
                        name="email"
                        value={kind}
                        defaultChecked={wanted}
                        aria-label={`${t('byEmail')}: ${when}`}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        name="message"
                        value={kind}
                        defaultChecked={byMessage}
                        aria-label={`${t('byMessage')}: ${when}`}
                      />
                    </td>
                    <th scope="row">{when}</th>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className={styles.hint}>{t('emailHint')}</p>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('scrapAlerts')}</legend>
          <label>
            <input
              type="checkbox"
              name="scrapAlerts"
              defaultChecked={settings?.scrapAlerts ?? true}
            />
            {t('showScrapAlerts')}
          </label>
          <p className={styles.hint}>{t('scrapAlertsHint')}</p>
        </fieldset>
      </FormRows>
    </form>
  );
}
