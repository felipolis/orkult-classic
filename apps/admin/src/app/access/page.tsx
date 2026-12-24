import type { Metadata } from 'next';
import { AccessForm } from '@/features/session/access-form.tsx';
import { AccessGone } from '@/features/session/access-gone.tsx';
import { DoorPage } from '@/features/session/door-page.tsx';
import { PhoneKey } from '@/features/session/phone-key.tsx';
import { ROLE_NAMES } from '@/lib/labels.ts';
import { staffService } from '@/server/services.ts';

export const metadata: Metadata = { title: 'seu acesso' };

type AccessPageProps = { searchParams: Promise<{ t?: string | string[] }> };

/** Where the link of an invitation, or of a new access, opens. */
export default async function AccessPage({ searchParams }: AccessPageProps) {
  const { t } = await searchParams;
  const token = typeof t === 'string' ? t : '';
  const { access } = await staffService().getAccess({ token });
  if (!access) {
    return (
      <DoorPage title="Este link não vale mais">
        <AccessGone />
      </DoorPage>
    );
  }
  return (
    <DoorPage
      title={access.name ? 'Seu novo acesso' : 'Bem-vindo(a) à equipe'}
      intro={
        <p>
          Você entra como <b>{ROLE_NAMES[access.role]}</b>. Escolha a sua senha e ligue o seu
          telefone: o painel pede os dois sempre que você entrar.
        </p>
      }
    >
      <AccessForm
        token={token}
        email={access.email}
        name={access.name}
        phone={<PhoneKey address={access.codeAddress} codeKey={access.codeKey} />}
      />
    </DoorPage>
  );
}
