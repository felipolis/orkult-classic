import type { Language } from '@orkult/contracts/account-rules';
import type { AccountEmailRequested } from '@orkult/contracts/accounts-events';

export type EmailKind =
  | NonNullable<AccountEmailRequested['email']>['$case']
  | 'friendRequest'
  | 'friendAccepted'
  | 'invitation'
  | 'scrap'
  | 'testimonial'
  | 'crushMatch'
  | 'teaser'
  | 'photoTag'
  | 'albumShared'
  | 'communityValidation'
  | 'eventInvite'
  | 'eventChanged'
  | 'eventCancelled'
  | 'fan'
  | 'communityInvite'
  | 'reportActed'
  | 'reportDismissed';

export type EmailText = {
  subject: string;
  /**
   * One per paragraph. A link is written [like this](/page). {token} is what a link carries: a
   * secret, or the id of what it opens. {name} is the name of whoever the e-mail is about, {uid}
   * their id and {message} the words that go with it: what they wrote, or the name of what they
   * invite to. A paragraph of {message} alone is left out without one.
   */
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
    confirmContact: {
      subject: 'confirme seu novo e-mail de contato',
      body: [
        'Olá,',
        'Você pediu para receber os avisos do orkult neste e-mail.',
        'Para confirmar, [clique aqui](/verify/contact?t={token}).',
        'O link vale por 24 horas. O e-mail que você usa para entrar no orkult continua o mesmo.',
      ],
      footnote: 'Se não foi você, ignore este e-mail. Nada vai acontecer.',
    },
    contactChanged: {
      subject: 'seu e-mail de contato mudou',
      body: [
        'Olá,',
        'Os avisos do orkult deixam de chegar neste e-mail: a partir de agora vão para outro, escolhido na sua conta.',
        'Para ver ou mudar o e-mail de contato, [edite o seu perfil](/profile/edit?tab=contact).',
      ],
      footnote:
        'Se não foi você, [escolha outra senha](/recover-password) agora: alguém pode estar usando a sua conta.',
    },
    friendRequest: {
      subject: '{name} enviou um pedido de amizade',
      body: [
        'Olá,',
        '{name} pediu para ser seu amigo no orkult.',
        'Para aceitar ou recusar, visite a sua [página inicial](/home).',
        'Para ver o perfil, [clique aqui](/profile?uid={uid}).',
      ],
      footnote: 'Se não conhece essa pessoa, recuse o pedido. Ela não fica sabendo.',
    },
    // "amizade aprovada" of 2008 has no text left: this one follows the friend request.
    friendAccepted: {
      subject: '{name} aceitou o seu pedido de amizade',
      body: [
        'Olá,',
        'Você e {name} agora são amigos no orkult.',
        'Para ver o perfil, [clique aqui](/profile?uid={uid}).',
      ],
      footnote: 'Você recebeu este e-mail porque pediu {name} em amizade no orkult.',
    },
    scrap: {
      subject: '{name} deixou um recado para você',
      body: [
        'Olá,',
        '{name} deixou um recado na sua página de recados.',
        'Para ler e responder, [clique aqui](/scraps).',
      ],
      footnote: 'Você recebeu este e-mail porque alguém deixou um recado para você no orkult.',
    },
    // The testimonial e-mail of 2008 has no source; it follows the scrap e-mail of Sep/2008.
    testimonial: {
      subject: '{name} escreveu um depoimento sobre você',
      body: [
        'Olá,',
        '{name} escreveu um depoimento sobre você.',
        'Ele só aparece no seu perfil depois que você aceitar. Para ler, aceitar ou recusar, visite a sua [página de depoimentos](/testimonials).',
      ],
      footnote:
        'Você recebeu este e-mail porque um amigo escreveu um depoimento sobre você no orkult.',
    },
    // "paqueras e alertas de cantadas" existed in Sep/2008; their words have no source.
    crushMatch: {
      subject: 'você e {name} estão nas paqueras um do outro',
      body: [
        'Olá,',
        '{name} colocou você nas paqueras, e você também colocou {name} nas suas.',
        'O resto é com vocês! Para ver o perfil, [clique aqui](/profile?uid={uid}).',
      ],
      footnote:
        'Você recebeu este e-mail porque você e outra pessoa se colocaram nas paqueras no orkult. Ninguém mais fica sabendo.',
    },
    teaser: {
      subject: '{name} mandou uma cantada para você',
      body: [
        'Olá,',
        '{name} mandou uma cantada para você:',
        '"{message}"',
        'Para ver o perfil, [clique aqui](/profile?uid={uid}).',
      ],
      footnote:
        'Você recebeu este e-mail porque alguém mandou uma cantada para você no orkult. Para não receber mais nada dessa pessoa, visite o perfil dela e clique em "ignorar".',
    },
    photoTag: {
      subject: '{name} marcou você em uma foto',
      body: [
        'Olá,',
        '{name} marcou você em uma foto no orkult.',
        'Para ver a foto, [clique aqui](/photo?pid={token}).',
      ],
      footnote:
        'Se não quiser aparecer nessa foto, abra a foto e clique em "excluir marcação" ao lado do seu nome.',
    },
    // The e-mails of events of Nov/2008 have no text left: these follow the others. {message} is
    // the event's title, and {token} its id.
    eventInvite: {
      subject: '{name} convidou você para um evento',
      body: [
        'Olá,',
        '{name} convidou você para o evento "{message}".',
        'Para ver o evento e responder, [clique aqui](/event?id={token}).',
      ],
      footnote: 'Você recebeu este e-mail porque um amigo convidou você para um evento no orkult.',
    },
    eventChanged: {
      subject: 'o evento "{message}" mudou',
      body: [
        'Olá,',
        '{name} mudou o evento "{message}": a data, o lugar ou os detalhes.',
        'Para ver como ficou, [clique aqui](/event?id={token}).',
      ],
      footnote: 'Você recebeu este e-mail porque foi convidado para este evento no orkult.',
    },
    eventCancelled: {
      subject: 'o evento "{message}" foi cancelado',
      body: [
        'Olá,',
        '{name} cancelou o evento "{message}".',
        'Para ver o evento, [clique aqui](/event?id={token}).',
      ],
      footnote: 'Você recebeu este e-mail porque foi convidado para este evento no orkult.',
    },
    fan: {
      subject: '{name} virou seu fã',
      body: [
        'Olá,',
        '{name} agora é seu fã no orkult.',
        'Para ver o perfil, [clique aqui](/profile?uid={uid}).',
      ],
      footnote: 'Você recebeu este e-mail porque um amigo virou seu fã no orkult.',
    },
    // {message} is the community's name, and {token} its id.
    communityInvite: {
      subject: '{name} convidou você para uma comunidade',
      body: [
        'Olá,',
        '{name} convidou você para a comunidade "{message}".',
        'Para conhecer a comunidade e participar, [clique aqui](/community?cmm={token}).',
      ],
      footnote:
        'Você recebeu este e-mail porque um amigo convidou você para uma comunidade no orkult.',
    },
    albumShared: {
      // Sent to any address, as an invitation is: the name stays out of the subject.
      subject: 'Um álbum de fotos foi compartilhado com você',
      body: [
        'Olá,',
        '{name} compartilhou com você um álbum de fotos do orkult.',
        '"{message}"',
        'Para ver o álbum, [clique aqui](/album?k={token}). Você não precisa ter conta.',
      ],
      footnote: 'O link é só seu: não o repasse. Se não conhece essa pessoa, ignore este e-mail.',
    },
    invitation: {
      // The name is typed by whoever sends: it stays out of the subject, where it would look like ours.
      subject: 'Você recebeu um convite para o orkult',
      body: [
        'Olá,',
        '{name} convidou você para o orkult, onde você encontra os seus amigos.',
        '"{message}"',
        'Para participar, [crie sua conta](/join).',
      ],
      footnote: 'Se não conhece essa pessoa, ignore este e-mail. Nada vai acontecer.',
    },
    communityValidation: {
      // Sent to the address the person typed, at the community's domain [inferred: no e-mail of
      // 2008 is known]. The community's name, typed by its owner, stays out of the subject.
      subject: 'confirme seu e-mail para participar da comunidade',
      body: [
        'Olá,',
        'Alguém pediu para participar da comunidade "{message}" do orkult usando este e-mail.',
        'Para confirmar e participar, [clique aqui](/community/validate?t={token}).',
        'O link vale por 24 horas e só funciona para quem fez o pedido.',
      ],
      footnote: 'Se não foi você, ignore este e-mail. Nada vai acontecer.',
    },
    // To whoever reported, once the staff decide [brazil 2008: the reporter heard of the result;
    // the wording of the e-mail is not known]. Which measure, and against whom, is never said.
    reportActed: {
      subject: 'sua denúncia foi analisada',
      body: [
        'Olá,',
        'Analisamos a sua denúncia de {message} e tomamos as medidas cabíveis, de acordo com os Termos de Uso do orkult.',
        'Obrigado por ajudar a manter o orkult um lugar seguro. Veja também as dicas do [Centro de segurança](/safety).',
      ],
      footnote: 'Por respeito a todos, não contamos qual medida foi tomada.',
    },
    reportDismissed: {
      subject: 'sua denúncia foi analisada',
      body: [
        'Olá,',
        'Analisamos a sua denúncia de {message} e não encontramos nada contra os Termos de Uso do orkult.',
        'Se algo mudar, você pode denunciar de novo. Veja também as dicas do [Centro de segurança](/safety).',
      ],
      footnote: 'Obrigado por ajudar a manter o orkult um lugar seguro.',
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
    confirmContact: {
      subject: 'confirm your new contact email',
      body: [
        'Hello,',
        'You asked to get the notices of orkult at this email.',
        'To confirm, [click here](/verify/contact?t={token}).',
        'The link works for 24 hours. The email you use to sign in to orkult stays the same.',
      ],
      footnote: 'If it was not you, ignore this email. Nothing will happen.',
    },
    contactChanged: {
      subject: 'your contact email was changed',
      body: [
        'Hello,',
        'The notices of orkult no longer come to this email: from now on they go to another one, chosen in your account.',
        'To see or change the contact email, [edit your profile](/profile/edit?tab=contact).',
      ],
      footnote:
        'If it was not you, [choose another password](/recover-password) now: someone may be using your account.',
    },
    friendRequest: {
      subject: '{name} has sent you a friend request',
      body: [
        'Hello,',
        '{name} has requested to be your friend on orkult.',
        'To accept or decline, visit your [home page](/home).',
        'To see the profile, [click here](/profile?uid={uid}).',
      ],
      footnote: 'If you do not know this person, decline the request. They will not be told.',
    },
    friendAccepted: {
      subject: '{name} has accepted your friend request',
      body: [
        'Hello,',
        'You and {name} are now friends on orkult.',
        'To see the profile, [click here](/profile?uid={uid}).',
      ],
      footnote: 'You received this e-mail because you asked {name} to be your friend on orkult.',
    },
    scrap: {
      subject: '{name} has left you a scrap',
      body: [
        'Hello,',
        '{name} has left a scrap in your scrapbook.',
        'To read it and reply, [click here](/scraps).',
      ],
      footnote: 'You received this e-mail because someone left you a scrap on orkult.',
    },
    testimonial: {
      subject: '{name} has written a testimonial about you',
      body: [
        'Hello,',
        '{name} has written a testimonial about you.',
        'It shows on your profile only once you accept it. To read, accept or decline it, visit your [testimonials page](/testimonials).',
      ],
      footnote:
        'You received this e-mail because a friend wrote a testimonial about you on orkult.',
    },
    crushMatch: {
      subject: 'you and {name} have each other on your crush lists',
      body: [
        'Hello,',
        '{name} added you to their crush list, and you added {name} to yours.',
        'The rest is up to you! To see the profile, [click here](/profile?uid={uid}).',
      ],
      footnote:
        'You received this e-mail because you and someone else added each other to your crush lists on orkult. Nobody else will know.',
    },
    teaser: {
      subject: '{name} has sent you a teaser',
      body: [
        'Hello,',
        '{name} has sent you a teaser:',
        '"{message}"',
        'To see the profile, [click here](/profile?uid={uid}).',
      ],
      footnote:
        'You received this e-mail because someone sent you a teaser on orkult. To get nothing else from this person, visit their profile and click "ignore".',
    },
    photoTag: {
      subject: '{name} has tagged you in a photo',
      body: [
        'Hello,',
        '{name} has tagged you in a photo on orkult.',
        'To see the photo, [click here](/photo?pid={token}).',
      ],
      footnote:
        'If you do not want to be in this photo, open it and click "remove tag" next to your name.',
    },
    eventInvite: {
      subject: '{name} has invited you to an event',
      body: [
        'Hello,',
        '{name} has invited you to the event "{message}".',
        'To see the event and answer, [click here](/event?id={token}).',
      ],
      footnote: 'You received this e-mail because a friend invited you to an event on orkult.',
    },
    eventChanged: {
      subject: 'the event "{message}" has changed',
      body: [
        'Hello,',
        '{name} has changed the event "{message}": its date, place or details.',
        'To see how it is now, [click here](/event?id={token}).',
      ],
      footnote: 'You received this e-mail because you were invited to this event on orkult.',
    },
    eventCancelled: {
      subject: 'the event "{message}" was cancelled',
      body: [
        'Hello,',
        '{name} has cancelled the event "{message}".',
        'To see the event, [click here](/event?id={token}).',
      ],
      footnote: 'You received this e-mail because you were invited to this event on orkult.',
    },
    fan: {
      subject: '{name} is now your fan',
      body: [
        'Hello,',
        '{name} is now your fan on orkult.',
        'To see the profile, [click here](/profile?uid={uid}).',
      ],
      footnote: 'You received this e-mail because a friend became your fan on orkult.',
    },
    communityInvite: {
      subject: '{name} has invited you to a community',
      body: [
        'Hello,',
        '{name} has invited you to the community "{message}".',
        'To see the community and join, [click here](/community?cmm={token}).',
      ],
      footnote: 'You received this e-mail because a friend invited you to a community on orkult.',
    },
    albumShared: {
      subject: 'A photo album was shared with you',
      body: [
        'Hello,',
        '{name} has shared an orkult photo album with you.',
        '"{message}"',
        'To see the album, [click here](/album?k={token}). You do not need an account.',
      ],
      footnote:
        'The link is yours alone: do not pass it on. If you do not know this person, ignore this email.',
    },
    invitation: {
      subject: 'You were invited to orkult',
      body: [
        'Hello,',
        '{name} invited you to orkult, where you find your friends.',
        '"{message}"',
        'To join, [create your account](/join).',
      ],
      footnote: 'If you do not know this person, ignore this email. Nothing will happen.',
    },
    communityValidation: {
      subject: 'confirm your email to join the community',
      body: [
        'Hello,',
        'Someone asked to join the orkult community "{message}" with this email.',
        'To confirm and join, [click here](/community/validate?t={token}).',
        'The link works for 24 hours, and only for whoever asked.',
      ],
      footnote: 'If it was not you, ignore this email. Nothing will happen.',
    },
    reportActed: {
      subject: 'your report was reviewed',
      body: [
        'Hello,',
        'We reviewed your report of {message} and took the appropriate action, under the orkult Terms of Use.',
        'Thank you for helping keep orkult a safe place. See also the tips of the [Safety center](/safety).',
      ],
      footnote: 'Out of respect for everyone, we do not say what action was taken.',
    },
    reportDismissed: {
      subject: 'your report was reviewed',
      body: [
        'Hello,',
        'We reviewed your report of {message} and found nothing against the orkult Terms of Use.',
        'If something changes, you may report it again. See also the tips of the [Safety center](/safety).',
      ],
      footnote: 'Thank you for helping keep orkult a safe place.',
    },
  },
};

/**
 * The last line of an e-mail one may turn off [inferred: the wording of 2008 is not known]:
 * for a member, that kind of e-mail; for someone outside Orkult, every e-mail to the address.
 */
export const stopLines: Record<Language, { kind: string; address: string }> = {
  'pt-BR': {
    kind: '[Clique aqui](/unsubscribe?t={unsubscribe}) para não receber mais este tipo de e-mail.',
    address:
      '[Clique aqui](/unsubscribe?t={unsubscribe}) para não receber mais e-mails do orkult neste endereço.',
  },
  en: {
    kind: '[Click here](/unsubscribe?t={unsubscribe}) to stop getting this kind of e-mail.',
    address:
      '[Click here](/unsubscribe?t={unsubscribe}) to stop getting e-mails from orkult at this address.',
  },
};
