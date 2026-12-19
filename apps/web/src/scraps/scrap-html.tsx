import styles from './scrap-html.module.css';

/**
 * The text of a scrap. Recados wrote this HTML and left only what is harmless in it: its own
 * tags, colours, smileys, links that open apart and the YouTube player of 2008.
 */
export function ScrapHtml({ html }: { html: string }) {
  return <div className={styles.html} dangerouslySetInnerHTML={{ __html: html }} />;
}
