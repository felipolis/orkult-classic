import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { queueLink } from '../../panel/links.ts';
import { DoorPage } from '../../session/door-page.tsx';
import { LoginForm } from '../../session/login-form.tsx';
import { getStaff } from '../../session/session.ts';

export const metadata: Metadata = { title: 'entrar' };

export default async function LoginPage() {
  if (await getStaff()) redirect(queueLink('abertos'));
  return (
    <DoorPage
      title="Painel da equipe"
      intro={<p>Entre com a sua conta da equipe. A conta do orkult não serve aqui.</p>}
    >
      <LoginForm />
      <p>Perdeu a senha ou o telefone? Peça um novo acesso a quem convidou você.</p>
    </DoorPage>
  );
}
