import styles from './formatted-html.module.css';

/**
 * Text people typed, as a service wrote it with @orkult/formatting: only what is harmless is
 * left, its own tags, colours, smileys, links that open apart and the YouTube player of 2008.
 */
export function FormattedHtml({ html, inline }: { html: string; inline?: boolean }) {
  const Tag = inline ? 'span' : 'div';
  // biome-ignore lint/security/noDangerouslySetInnerHtml: written by @orkult/formatting, which escapes whatever was typed.
  return <Tag className={styles.html} dangerouslySetInnerHTML={{ __html: html }} />;
}
