import type { Member } from '@orkult/contracts/staff';
import { manages } from '@orkult/contracts/staff-roles';
import { CastroPage, Frame, LinkButton } from '@orkult/ui';
import type { ReactNode } from 'react';
import { logOut } from '@/features/session/actions.ts';
import { siteLink } from '@/lib/content-link.ts';
import { ROLE_NAMES } from '@/lib/labels.ts';
import { appsLink, queueLink, recordLink, teamLink } from '@/lib/links.ts';
import styles from './panel-page.module.css';

type PanelPageProps = { staff: Member; children: ReactNode };

/**
 * A page of the panel, in the castro layout of the site: the sections this role opens on the
 * bar, the rules of the work at the left, and links to the site at the foot.
 */
export function PanelPage({ staff, children }: PanelPageProps) {
  return (
    <CastroPage
      menu={[
        { label: 'Casos abertos', href: queueLink('abertos') },
        { label: 'Meus casos', href: queueLink('meus') },
        { label: 'Decididos', href: queueLink('decididos') },
        { label: 'Aplicativos', href: appsLink() },
        ...(manages(staff)
          ? [
              { label: 'Registro', href: recordLink('casos') },
              { label: 'Equipe', href: teamLink() },
            ]
          : []),
      ]}
      menuEnd={
        <form action={logOut} className={styles.who}>
          <b title={staff.email}>{staff.name}</b> · {ROLE_NAMES[staff.role]} ·{' '}
          <LinkButton>sair</LinkButton>
        </form>
      }
      footer={[
        { label: 'Ver o orkult', href: siteLink('/') },
        { label: 'Centro de segurança', href: siteLink('/safety') },
        { label: 'Termos de uso', href: siteLink('/terms') },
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
        <li>
          Se o caso ou o aplicativo é seu, de alguém próximo, ou se foi você quem denunciou,{' '}
          <b>deixe para outra pessoa</b>.
        </li>
        <li>Quem denunciou recebe um e-mail; quem foi denunciado, não.</li>
        <li>Tudo o que você abre e decide fica no registro.</li>
      </ul>
    </Frame>
  );
}
