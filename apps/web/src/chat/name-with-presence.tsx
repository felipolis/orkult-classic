import type { ReactNode } from 'react';
import styles from './name-with-presence.module.css';
import { PresenceDot } from './presence-dot.tsx';
import type { PresenceName } from './shapes.ts';

type NameWithPresenceProps = {
  /** None when the person is not on line for whoever looks: then only the name shows. */
  presence?: PresenceName;
  /** Under the name: "disponível", or the choice of one's own. */
  line?: ReactNode;
  /** The name, as a link. */
  children: ReactNode;
};

/** A name at the top of the left column, with the ball of the chat before it. */
export function NameWithPresence({ presence, line, children }: NameWithPresenceProps) {
  return (
    <div>
      <div className={styles.name}>
        {presence && <PresenceDot presence={presence} />}
        {children}
      </div>
      {line && <div className={styles.presence}>{line}</div>}
    </div>
  );
}
