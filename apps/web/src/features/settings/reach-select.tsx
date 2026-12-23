import { getTranslations } from 'next-intl/server';
import { REACHES, type ReachName } from './reach.ts';
import styles from './settings.module.css';

type ReachSelectProps = { name: string; label: string; chosen: ReachName };

/** A row of the privacy tab: a feature, and the select of who it reaches beside it. */
export async function ReachSelect({ name, label, chosen }: ReachSelectProps) {
  const t = await getTranslations('Settings');
  return (
    <div className={styles.choice}>
      <label htmlFor={name}>{label}</label>
      <select id={name} name={name} defaultValue={chosen}>
        {REACHES.map((reach) => (
          <option key={reach} value={reach}>
            {t(`reach.${reach}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
