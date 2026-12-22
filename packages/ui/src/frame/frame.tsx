import { type ReactNode, useId } from 'react';
import styles from './frame.module.css';

type FrameProps = {
  title?: ReactNode;
  /** h1 for the box that is the page itself; the boxes around it are h2. */
  heading?: 'h1' | 'h2';
  /** As large as "Bem-vindo(a), Eduardo" or the name on a profile. */
  large?: boolean;
  /** The very round top right corner of the box "Bem-vindo(a)". */
  roundCorner?: boolean;
  /** Where the page is, under the title: "Início > Meu perfil". */
  trail?: ReactNode;
  /** At the top right, beside the title, such as the box "pesquisar aplicativos". */
  tools?: ReactNode;
  /** Links and buttons under a line at the bottom, such as "ver todos". */
  footer?: ReactNode;
  children: ReactNode;
};

/** The white rounded box that holds everything in castro. */
export function Frame(props: FrameProps) {
  const {
    title,
    heading: Heading = 'h2',
    large,
    roundCorner,
    trail,
    tools,
    footer,
    children,
  } = props;
  // The title names the box, so a screen reader can jump from box to box.
  const titleId = useId();
  return (
    <section
      className={[styles.frame, tools && styles.withTools, roundCorner && styles.roundCorner]
        .filter(Boolean)
        .join(' ')}
      aria-labelledby={title ? titleId : undefined}
    >
      {title && (
        <Heading id={titleId} className={large ? styles.largeTitle : styles.title}>
          {title}
        </Heading>
      )}
      {trail && <nav className={styles.trail}>{trail}</nav>}
      {tools && <div className={styles.tools}>{tools}</div>}
      <div className={title ? styles.bodyUnderTitle : styles.body}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </section>
  );
}
