import type { Language } from './languages.ts';

type Rule = { title: string; text: string };

/** Everything the site says that is not about one app. */
type Texts = {
  title: string;
  description: string;
  apps: string;
  about: string;
  otherLanguage: string;
  headline: string;
  lead: string;
  seeApps: string;
  inTheJar: string;
  aboutTitle: string;
  aboutText: string;
  rules: Rule[];
  add: string;
  addNote: string;
  onProfile: string;
  others: string;
  footer: string;
};

export const TEXTS: Record<Language, Texts> = {
  'pt-BR': {
    title: 'Marble Jar: apps para o orkult',
    description: 'O estúdio de Pipoca, Mimos, Quem Me Conhece? e Xis ou Bola, os apps do orkult.',
    apps: 'Apps',
    about: 'Quem somos',
    otherLanguage: 'English',
    headline: 'Apps do tamanho de uma bolinha de gude',
    lead: 'Fazemos apps pequenos para o orkult. Já são quatro, e todos ficam melhores com os amigos.',
    seeApps: 'Ver os quatro apps',
    inTheJar: 'O que tem no pote',
    aboutTitle: 'Quem somos',
    aboutText:
      'O Marble Jar é um estúdio pequeno que gosta de brincadeiras rápidas: aquelas que cabem no intervalo e viram assunto no recado de amanhã. Tudo o que sai do pote segue três regras.',
    rules: [
      {
        title: 'Uma coisa só',
        text: 'Cada app faz uma coisa, e você entende qual é no primeiro minuto.',
      },
      {
        title: 'Sem cadastro',
        text: 'O app abre dentro do orkult, com o seu nome e os seus amigos. Nunca pedimos senha.',
      },
      {
        title: 'Só fala se você deixar',
        text: 'Você escolhe se o app posta atualizações, e nenhuma mensagem sai sem você confirmar.',
      },
    ],
    add: 'Adicionar no orkult',
    addNote: 'É de graça. O botão abre o app no diretório do orkult.',
    onProfile: 'No seu perfil',
    others: 'Também no pote',
    footer: 'O Marble Jar é um estúdio inventado, parte do Orkult, uma homenagem ao Orkut de 2008.',
  },
  en: {
    title: 'Marble Jar: apps for orkult',
    description: 'The studio behind Pipoca, Mimos, Quem Me Conhece? and Xis ou Bola, on orkult.',
    apps: 'Apps',
    about: 'About us',
    otherLanguage: 'Português',
    headline: 'Apps the size of a marble',
    lead: 'We make small apps for orkult. There are four so far, and all of them are better with friends.',
    seeApps: 'See the four apps',
    inTheJar: 'What’s in the jar',
    aboutTitle: 'About us',
    aboutText:
      'Marble Jar is a small studio with a soft spot for quick games: the kind that fit in a break and turn into tomorrow’s scrap. Everything that leaves the jar follows three rules.',
    rules: [
      {
        title: 'Just one thing',
        text: 'Each app does one thing, and you know what it is within a minute.',
      },
      {
        title: 'No sign-up',
        text: 'The app opens inside orkult, with your name and your friends. We never ask for a password.',
      },
      {
        title: 'Speaks only if you let it',
        text: 'You choose whether an app posts updates, and no message leaves until you confirm it.',
      },
    ],
    add: 'Add on orkult',
    addNote:
      'It’s free. The button opens the app in the orkult directory. The app is in Portuguese.',
    onProfile: 'On your profile',
    others: 'Also in the jar',
    footer: 'Marble Jar is a made-up studio, part of Orkult, a homage to the Orkut of 2008.',
  },
};
