import styles from './tabs.module.css';

export type TabLink = { key: string; label: string; href: string };

type TabsProps = {
  tabs: TabLink[];
  current: string;
  /** What the tabs are, for a screen reader. */
  label: string;
};

/** The tabs of a castro page, as "editar perfil" and "configurações": the open one is dark blue. */
export function Tabs({ tabs, current, label }: TabsProps) {
  return (
    <nav className={styles.tabs} aria-label={label}>
      {tabs.map(({ key, label: name, href }) =>
        key === current ? (
          <span key={key} className={styles.tab} aria-current="page">
            {name}
          </span>
        ) : (
          <a key={key} className={styles.otherTab} href={href}>
            {name}
          </a>
        ),
      )}
    </nav>
  );
}
