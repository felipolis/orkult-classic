import { Action } from '@orkult/contracts/moderation';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import { RecordStep, Role } from '@orkult/contracts/staff';

// The panel is only for the staff, who work in Portuguese: it has no other language.

export const KIND_NAMES: Record<ContentKind, string> = {
  [ContentKind.CONTENT_KIND_UNSPECIFIED]: '—',
  [ContentKind.CONTENT_KIND_PROFILE]: 'perfil',
  [ContentKind.CONTENT_KIND_COMMUNITY]: 'comunidade',
  [ContentKind.CONTENT_KIND_PHOTO]: 'foto',
  [ContentKind.CONTENT_KIND_SCRAP]: 'recado',
  [ContentKind.CONTENT_KIND_TOPIC]: 'tópico',
  [ContentKind.CONTENT_KIND_POLL]: 'enquete',
  [ContentKind.CONTENT_KIND_COMMUNITY_EVENT]: 'evento de comunidade',
  [ContentKind.CONTENT_KIND_MESSAGE]: 'mensagem',
  [ContentKind.CONTENT_KIND_FRIEND_REQUEST]: 'pedido de amizade',
  [ContentKind.CONTENT_KIND_CONVERSATION]: 'bate-papo',
  [ContentKind.CONTENT_KIND_APP]: 'aplicativo',
  [ContentKind.UNRECOGNIZED]: '—',
};

export const REASON_NAMES: Record<Reason, string> = {
  [Reason.REASON_UNSPECIFIED]: '—',
  [Reason.REASON_FAKE]: 'perfil falso',
  [Reason.REASON_NUDITY]: 'nudez',
  [Reason.REASON_INAPPROPRIATE_PHOTO]: 'foto inadequada',
  [Reason.REASON_ILLEGAL]: 'conteúdo ilegal',
  [Reason.REASON_OFFENSIVE]: 'ofensivo',
  [Reason.REASON_IMPERSONATION]: 'passa-se por outra pessoa',
  [Reason.REASON_CHILD_ABUSE]: 'pornografia infantil',
  [Reason.REASON_HATE]: 'racismo ou ódio',
  [Reason.REASON_VIOLENCE]: 'ameaça de violência',
  [Reason.REASON_DEFAMATION]: 'difamação',
  [Reason.REASON_SPAM]: 'spam',
  [Reason.REASON_HARASSMENT]: 'assédio',
  [Reason.REASON_OTHER]: 'outro',
  [Reason.UNRECOGNIZED]: '—',
};

/** What each decision does, as the buttons of the panel say it. */
export const ACTION_NAMES: Record<Action, string> = {
  [Action.ACTION_UNSPECIFIED]: '—',
  [Action.ACTION_REMOVE]: 'remover o conteúdo',
  [Action.ACTION_MARK_UNSAFE]: 'marcar como impróprio',
  [Action.ACTION_MARK_SAFE]: 'marcar como seguro',
  [Action.ACTION_SUSPEND]: 'suspender a conta do autor',
  [Action.ACTION_REMOVE_ACCOUNT]: 'excluir a conta do autor',
  [Action.ACTION_DISMISS]: 'arquivar: nada fere as regras',
  [Action.UNRECOGNIZED]: '—',
};

/** What was decided, as the queue and the case say it afterwards. */
export const DECISION_NAMES: Record<Action, string> = {
  [Action.ACTION_UNSPECIFIED]: '—',
  [Action.ACTION_REMOVE]: 'conteúdo removido',
  [Action.ACTION_MARK_UNSAFE]: 'marcado como impróprio',
  [Action.ACTION_MARK_SAFE]: 'marcado como seguro',
  [Action.ACTION_SUSPEND]: 'conta do autor suspensa',
  [Action.ACTION_REMOVE_ACCOUNT]: 'conta do autor excluída',
  [Action.ACTION_DISMISS]: 'arquivado: nada fere as regras',
  [Action.UNRECOGNIZED]: '—',
};

export const ROLE_NAMES: Record<Role, string> = {
  [Role.ROLE_UNSPECIFIED]: '—',
  [Role.ROLE_MODERATOR]: 'moderador(a)',
  [Role.ROLE_ADMINISTRATOR]: 'administrador(a)',
  [Role.ROLE_OWNER]: 'dono(a)',
  [Role.UNRECOGNIZED]: '—',
};

/** A step of Equipe's record: the name of whom it was done to comes after it. */
export const TEAM_STEPS: Record<RecordStep, string> = {
  [RecordStep.RECORD_STEP_UNSPECIFIED]: '—',
  [RecordStep.RECORD_STEP_LOGGED_IN]: 'entrou',
  [RecordStep.RECORD_STEP_LOGGED_OUT]: 'saiu',
  [RecordStep.RECORD_STEP_WRONG_CODE]: 'acertou a senha e errou o código',
  [RecordStep.RECORD_STEP_INVITED]: 'convidou',
  [RecordStep.RECORD_STEP_RENEWED_ACCESS]: 'deu novo acesso a',
  [RecordStep.RECORD_STEP_TOOK_ACCESS]: 'escolheu a senha e ligou o telefone',
  [RecordStep.RECORD_STEP_REMOVED]: 'removeu',
  [RecordStep.RECORD_STEP_CREATED_OWNER]: 'criou a conta de',
  [RecordStep.RECORD_STEP_RECOVERED_OWNER]: 'recuperou o acesso de',
  [RecordStep.UNRECOGNIZED]: '—',
};

/** How Moderação writes each step down, and how the panel reads it. */
const AUDIT_NAMES: Record<string, string> = {
  looked: 'abriu o caso',
  took: 'pegou o caso',
  released: 'soltou o caso',
  held: 'reteve para a Justiça',
  'let go': 'liberou a retenção',
  removed: 'removeu o conteúdo',
  'marked unsafe': 'marcou como impróprio',
  'marked safe': 'marcou como seguro',
  suspended: 'suspendeu a conta',
  'removed the account': 'excluiu a conta',
  dismissed: 'arquivou',
  'approved app': 'aprovou o aplicativo',
  'refused app': 'recusou o aplicativo',
};

const UNTIL = / until (\S+)$/;

/** A step of the record in Portuguese; a suspension also says until when. */
export function auditStep(what: string): { step: string; until?: Date } {
  const until = UNTIL.exec(what)?.[1];
  const name = what.replace(UNTIL, '');
  return { step: AUDIT_NAMES[name] ?? name, ...(until ? { until: new Date(until) } : {}) };
}
