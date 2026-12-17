import type { Language } from '@orkult/contracts/account-rules';
import type { AccountEmailRequested } from '@orkult/contracts/accounts-events';

export type EmailKind = NonNullable<AccountEmailRequested['email']>['$case'];

export type EmailText = {
  subject: string;
  /** One per paragraph. A link is written [like this](/page), and {token} is the secret it carries. */
  body: string[];
  /** After the "* * *", as in the e-mails of 2008. */
  footnote: string;
};

export const texts: Record<Language, Record<EmailKind, EmailText>> = {
  'pt-BR': {
    confirmSignUp: {
      subject: 'confirme seu e-mail',
      body: [
        'Olá,',
        'Falta só um passo para você entrar no orkult: confirmar que este e-mail é seu.',
        'Para confirmar, [clique aqui](/verify?t={token}).',
        'O link vale por 24 horas e pede a senha que você escolheu.',
      ],
      footnote: 'Se você não criou uma conta no orkult, ignore este e-mail. Nada vai acontecer.',
    },
    alreadyMember: {
      subject: 'você já tem uma conta',
      body: [
        'Olá,',
        'Alguém tentou criar uma conta no orkult com este e-mail, mas você já tem uma.',
        'Para entrar, visite o [orkult](/).',
        'Se você esqueceu a senha, [escolha uma nova](/recover-password).',
      ],
      footnote: 'Se não foi você, ignore este e-mail. Sua conta continua como estava.',
    },
    resetPassword: {
      subject: 'escolha uma nova senha',
      body: [
        'Olá,',
        'Alguém pediu uma nova senha para a sua conta do orkult.',
        'Para escolher a senha, [clique aqui](/new-password?t={token}).',
        'O link vale por 1 hora e funciona uma vez só.',
      ],
      footnote: 'Se não foi você, ignore este e-mail. Sua senha continua a mesma.',
    },
    noAccount: {
      subject: 'este e-mail não tem conta',
      body: [
        'Olá,',
        'Alguém pediu uma nova senha do orkult para este e-mail, mas não existe conta com ele.',
        'Se foi você, talvez tenha se cadastrado com outro endereço: [tente de novo](/recover-password).',
        'Se ainda não participa, [entre no orkult](/join).',
      ],
      footnote: 'Se não foi você, ignore este e-mail.',
    },
    passwordChanged: {
      subject: 'sua senha mudou',
      body: [
        'Olá,',
        'A senha da sua conta do orkult acabou de ser trocada, e as sessões abertas foram encerradas.',
        'Para entrar com a senha nova, visite o [orkult](/).',
      ],
      footnote:
        'Se não foi você, [escolha outra senha](/recover-password) agora e confira quem tem acesso ao seu e-mail.',
    },
  },
  en: {
    confirmSignUp: {
      subject: 'confirm your email',
      body: [
        'Hello,',
        'There is only one step left to join orkult: confirming that this email is yours.',
        'To confirm it, [click here](/verify?t={token}).',
        'The link works for 24 hours and asks for the password you chose.',
      ],
      footnote: 'If you did not sign up for orkult, ignore this email. Nothing will happen.',
    },
    alreadyMember: {
      subject: 'you already have an account',
      body: [
        'Hello,',
        'Someone tried to create an orkult account with this email, but you already have one.',
        'To sign in, visit [orkult](/).',
        'If you forgot your password, [choose a new one](/recover-password).',
      ],
      footnote: 'If it was not you, ignore this email. Your account stays as it was.',
    },
    resetPassword: {
      subject: 'choose a new password',
      body: [
        'Hello,',
        'Someone asked for a new password for your orkult account.',
        'To choose it, [click here](/new-password?t={token}).',
        'The link works for 1 hour, and only once.',
      ],
      footnote: 'If it was not you, ignore this email. Your password stays the same.',
    },
    noAccount: {
      subject: 'no account with this email',
      body: [
        'Hello,',
        'Someone asked for a new orkult password for this email, but it has no account.',
        'If it was you, you may have signed up with another address: [try again](/recover-password).',
        'If you are not a member yet, [join orkult](/join).',
      ],
      footnote: 'If it was not you, ignore this email.',
    },
    passwordChanged: {
      subject: 'your password was changed',
      body: [
        'Hello,',
        'The password of your orkult account was just changed, and every open session was closed.',
        'To sign in with the new password, visit [orkult](/).',
      ],
      footnote:
        'If it was not you, [choose another password](/recover-password) now and check who has access to your email.',
    },
  },
};
