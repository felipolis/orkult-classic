import type { StaffEmailRequested } from '@orkult/contracts/staff-events';
import type { EmailText } from './texts.js';

export type StaffEmailKind = NonNullable<StaffEmailRequested['email']>['$case'];

/** To the staff: only in Portuguese, like their panel, where the links go. */
export const staffTexts: Record<StaffEmailKind, EmailText> = {
  staffInvited: {
    subject: '{name} convidou você para a equipe',
    body: [
      'Olá,',
      '{name} convidou você para a equipe do orkult.',
      'Para escolher a sua senha e ligar o seu telefone, [clique aqui](/access?t={token}).',
      'O link vale por 24 horas e funciona uma vez só. Tenha o telefone à mão, com um aplicativo de códigos instalado.',
    ],
    footnote:
      'O link é só seu: não o repasse, nem para alguém da equipe. Se você não esperava este convite, ignore este e-mail.',
  },
  staffAccessRenewed: {
    subject: 'seu novo acesso ao painel',
    body: [
      'Olá,',
      'Alguém que cuida da equipe do orkult deu a você um novo acesso ao painel. O antigo parou de funcionar.',
      'Para escolher a nova senha e ligar o telefone, [clique aqui](/access?t={token}).',
      'O link vale por 24 horas e funciona uma vez só.',
    ],
    footnote:
      'Se você não pediu um novo acesso, fale com quem cuida da equipe antes de usar o link.',
  },
  staffAccessTaken: {
    subject: 'seu acesso ao painel está pronto',
    body: [
      'Olá,',
      'A senha e o telefone do seu acesso ao painel da equipe acabaram de ser escolhidos.',
      'Para entrar, visite o [painel](/).',
    ],
    footnote: 'Se não foi você, avise agora quem cuida da equipe: outra pessoa usou o seu link.',
  },
  staffWrongCode: {
    subject: 'alguém pode saber a sua senha do painel',
    body: [
      'Olá,',
      'Alguém tentou entrar no painel da equipe com a sua senha certa, mas errou o código do telefone. A tentativa veio do endereço de rede {message}.',
      'Se foi você, não precisa fazer nada.',
    ],
    footnote:
      'Se não foi você, peça agora um novo acesso a quem cuida da equipe: assim a senha antiga para de funcionar.',
  },
};
