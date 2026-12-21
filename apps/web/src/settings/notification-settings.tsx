import { FormRows, SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { notifications } from '../server/notifications.ts';
import { saveEmailSettings } from './actions.ts';
import { emailLabelOf } from './email-labels.ts';
import styles from './settings.module.css';

/** "notificações": a box for each kind of e-mail. */
export async function NotificationSettings({ userId }: { userId: string }) {
  const t = await getTranslations('Settings');
  const { settings } = await notifications().getSettings({ userId });
  return (
    <form action={saveEmailSettings} className={styles.form}>
      <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>
        <fieldset className={styles.group}>
          <legend>{t('emailWhen')}</legend>
          {(settings?.emails ?? []).flatMap(({ kind, wanted }) => {
            const label = emailLabelOf(kind);
            if (!label) return [];
            return [
              <label key={kind}>
                <input type="checkbox" name="email" value={kind} defaultChecked={wanted} />
                {t(`email.${label}`)}
              </label>,
            ];
          })}
          <p className={styles.hint}>{t('emailHint')}</p>
        </fieldset>
      </FormRows>
    </form>
  );
}
