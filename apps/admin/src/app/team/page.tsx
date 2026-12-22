import type { ListedMember, Member } from '@orkult/contracts/staff';
import { rolesBelow } from '@orkult/contracts/staff-roles';
import { Frame, SmallButton, SmallButtonLink } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ROLE_NAMES } from '../../panel/labels.ts';
import { teamLink } from '../../panel/links.ts';
import { PanelPage } from '../../panel/panel-page.tsx';
import { dateWriter } from '../../panel/when.ts';
import { staffService } from '../../server/services.ts';
import { unlessRefused } from '../../server/unless-refused.ts';
import { requireStaff } from '../../session/session.ts';
import { removeMember, renewAccess } from '../../team/actions.ts';
import { InviteForm } from '../../team/invite-form.tsx';
import styles from './team.module.css';

export const metadata: Metadata = { title: 'equipe' };

const DONE: Record<string, string> = {
  convidou: 'Convite enviado. A pessoa aparece aqui como convidada até usar o link.',
  acesso: 'Novo acesso enviado. O que a pessoa usava antes já não funciona.',
  removeu: 'Pronto: a pessoa não entra mais no painel.',
  'ja-saiu': 'Nada mudou: esta pessoa já não está na equipe.',
};

type TeamPageProps = {
  searchParams: Promise<{ feito?: string; remover?: string; acesso?: string }>;
};

/** Who is of the staff, and what whoever manages may do about each one below. */
export default async function TeamPage({ searchParams }: TeamPageProps) {
  const { feito, remover, acesso } = await searchParams;
  const staff = await requireStaff();
  const answer = await unlessRefused(staffService().listMembers({ staffId: staff.memberId }));
  if (!answer) notFound();
  const write = await dateWriter();
  const below = rolesBelow(staff.role);
  const chosen = answer.members.find(
    ({ member }) =>
      member && below.includes(member.role) && member.memberId === (remover ?? acesso),
  )?.member;

  return (
    <PanelPage staff={staff}>
      {chosen && <Confirm member={chosen} removing={remover !== undefined} />}
      <Frame title={`Equipe (${answer.members.length})`} heading="h1" large>
        {!chosen && feito && DONE[feito] && (
          <p className={styles.done} role="status">
            {DONE[feito]}
          </p>
        )}
        <table className={styles.table}>
          <thead>
            <tr>
              <th>quem</th>
              <th>papel</th>
              <th>situação</th>
              <th>
                <span className={styles.unseen}>o que fazer</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {answer.members.map((listed) => {
              const { member } = listed;
              if (!member) return null;
              return (
                <tr key={member.memberId}>
                  <td>
                    <b>{member.name || member.email}</b>
                    {member.memberId === staff.memberId && ' (você)'}
                    {member.name && <span className={styles.email}>{member.email}</span>}
                  </td>
                  <td>{ROLE_NAMES[member.role]}</td>
                  <td>{situation(listed, member, write)}</td>
                  <td className={styles.change}>
                    {below.includes(member.role) && (
                      <>
                        <SmallButtonLink href={teamLink({ acesso: member.memberId })}>
                          novo acesso
                        </SmallButtonLink>
                        <SmallButtonLink href={teamLink({ remover: member.memberId })}>
                          remover
                        </SmallButtonLink>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Frame>
      <Frame title="Convidar para a equipe">
        <InviteForm roles={below.map((role) => ({ role, name: ROLE_NAMES[role] }))} />
      </Frame>
    </PanelPage>
  );
}

function situation(
  { linkExpiresAt, lastLogInAt }: ListedMember,
  { name }: Member,
  write: (moment: Date | undefined) => string,
): string {
  if (!linkExpiresAt) return `entrou por último em ${write(lastLogInAt)}`;
  const waiting = name ? 'esperando usar o novo acesso' : 'convidado(a), ainda não entrou';
  return linkExpiresAt.getTime() > Date.now()
    ? `${waiting}; o link vale até ${write(linkExpiresAt)}`
    : `${waiting}; o link venceu em ${write(linkExpiresAt)}`;
}

/** Asked before anything that ends someone's access. */
function Confirm({ member, removing }: { member: Member; removing: boolean }) {
  const name = member.name || member.email;
  return (
    <Frame title={removing ? `Remover ${name}?` : `Novo acesso para ${name}?`}>
      <form action={removing ? removeMember : renewAccess} className={styles.confirm}>
        <input type="hidden" name="member" value={member.memberId} />
        <p>
          {removing
            ? 'A pessoa sai do painel na hora, mesmo que esteja usando agora. O que ela fez continua no registro.'
            : `Um link novo vai para ${member.email}. ${
                member.name
                  ? 'A senha, o telefone e as sessões de agora param de funcionar na hora.'
                  : 'O link do convite deixa de valer.'
              }`}
        </p>
        <div className={styles.buttons}>
          <SmallButton>{removing ? 'remover da equipe' : 'mandar novo acesso'}</SmallButton>
          <SmallButtonLink href={teamLink()}>cancelar</SmallButtonLink>
        </div>
      </form>
    </Frame>
  );
}
