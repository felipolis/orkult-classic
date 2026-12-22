import { CastroPage, Frame } from '@orkult/ui';
import type { ReactNode } from 'react';
import { appsLink, auditLink, queueLink } from './links.ts';
import styles from './panel-page.module.css';

type PanelPageProps = { signedInAs: string; children: ReactNode };

/**
 * A page of the panel, in the castro layout of the site: its sections on the bar, the rules of
 * the work at the left, and a way back to the site.
 */
export function PanelPage({ signedInAs, children }: PanelPageProps) {
  return (
    <CastroPage
      menu={[
        { label: 'Casos abertos', href: queueLink('abertos') },
        { label: 'Meus casos', href: queueLink('meus') },
        { label: 'Decididos', href: queueLink('decididos') },
        { label: 'Aplicativos', href: appsLink() },
        { label: 'Registro', href: auditLink() },
      ]}
      menuEnd={
        <span className={styles.who}>
          <b>{signedInAs}</b> · <a href="/home">voltar ao orkult</a>
        </span>
      }
      footer={[
        { label: 'Centro de segurança', href: '/safety' },
        { label: 'Termos de uso', href: '/terms' },
      ]}
      footerEnd={[
        <span key="internal" className={styles.internal}>
          painel da equipe · uso interno
        </span>,
      ]}
      side={<Rules />}
    >
      {children}
    </CastroPage>
  );
}

/** What every case asks of whoever decides it. */
function Rules() {
  return (
    <Frame title="Como trabalhar">
      <ul className={styles.rules}>
        <li>
          Conteúdo <b>ilegal</b> vem primeiro na fila e fica retido para a Justiça.
        </li>
        <li>
          <b>Passar-se por outra pessoa</b> tem resposta em até 15 dias úteis.
        </li>
        <li>Pegue o caso antes de decidir: só quem pegou pode decidir.</li>
        <li>Quem denunciou recebe um e-mail; quem foi denunciado, não.</li>
        <li>Tudo o que você abre e decide fica no registro.</li>
      </ul>
    </Frame>
  );
}
