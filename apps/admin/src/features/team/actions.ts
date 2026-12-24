'use server';

import { redirect } from 'next/navigation';
import { requireStaff } from '@/features/session/session.ts';
import { teamLink } from '@/lib/links.ts';
import { clientAddress } from '@/server/client-address.ts';
import { staffService } from '@/server/services.ts';
import { unlessRefused } from '@/server/unless-refused.ts';

// Equipe checks on each call what whoever is signed in may do, and to whom.

export type InviteState = { error?: string; email?: string; role?: string };

export async function invite(_: InviteState, form: FormData): Promise<InviteState> {
  const { memberId: staffId } = await requireStaff();
  const email = String(form.get('email') ?? '');
  const role = String(form.get('role') ?? '');
  const answer = await unlessRefused(
    staffService().invite({
      staffId,
      email,
      role: Number(role),
      clientAddress: await clientAddress(),
    }),
  );
  if (answer?.invited) redirect(teamLink({ feito: 'convidou' }));
  return {
    email,
    role,
    error: answer
      ? 'Este e-mail já é de alguém da equipe, ou já foi convidado.'
      : 'Confira o e-mail e o papel.',
  };
}

export async function renewAccess(form: FormData): Promise<void> {
  const answer = await unlessRefused(staffService().renewAccess(await change(form)));
  redirect(teamLink({ feito: answer?.renewed ? 'acesso' : 'ja-saiu' }));
}

export async function removeMember(form: FormData): Promise<void> {
  const answer = await unlessRefused(staffService().removeMember(await change(form)));
  redirect(teamLink({ feito: answer?.removed ? 'removeu' : 'ja-saiu' }));
}

async function change(form: FormData) {
  const { memberId: staffId } = await requireStaff();
  return {
    staffId,
    memberId: String(form.get('member') ?? ''),
    clientAddress: await clientAddress(),
  };
}
