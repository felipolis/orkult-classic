import styles from './app-logo.module.css';

/**
 * The 120×60 picture of an app, served by the app's own site, or half that in the right column;
 * an app without one shows an empty frame, as one did in 2008.
 */
export function AppLogo({ url, small = false }: { url: string; small?: boolean }) {
  const size = small ? styles.small : styles.large;
  if (!url) return <span className={`${styles.empty} ${size}`} />;
  return (
    // biome-ignore lint/performance/noImgElement: a picture on the app's own site, already sized.
    <img
      className={`${styles.logo} ${size}`}
      src={url}
      alt=""
      width={small ? 60 : 120}
      height={small ? 30 : 60}
      referrerPolicy="no-referrer"
    />
  );
}
