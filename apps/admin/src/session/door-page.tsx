import { CastroPage, Frame } from '@orkult/ui';
import type { ReactNode } from 'react';
import styles from './door-page.module.css';

type DoorPageProps = { title: string; intro?: ReactNode; children: ReactNode };

/** A page of who is not in yet: the look of the panel, without its sections. */
export function DoorPage({ title, intro, children }: DoorPageProps) {
  return (
    <CastroPage
      menu={[]}
      footer={[]}
      footerEnd={[
        <span key="internal" className={styles.internal}>
          painel da equipe · uso interno
        </span>,
      ]}
    >
      <div className={styles.door}>
        <Frame title={title} heading="h1" large>
          <div className={styles.body}>
            {intro}
            {children}
          </div>
        </Frame>
      </div>
    </CastroPage>
  );
}
