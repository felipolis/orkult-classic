import type { ImageMetadata } from 'astro';
import mimosCanvas from './images/mimos-canvas.webp';
import mimosMarble from './images/mimos-marble.webp';
import mimosProfile from './images/mimos-profile.webp';
import pipocaCanvas from './images/pipoca-canvas.webp';
import pipocaMarble from './images/pipoca-marble.webp';
import pipocaProfile from './images/pipoca-profile.webp';
import quemMeConheceCanvas from './images/quem-me-conhece-canvas.webp';
import quemMeConheceMarble from './images/quem-me-conhece-marble.webp';
import quemMeConheceProfile from './images/quem-me-conhece-profile.webp';
import xisOuBolaCanvas from './images/xis-ou-bola-canvas.webp';
import xisOuBolaMarble from './images/xis-ou-bola-marble.webp';
import xisOuBolaProfile from './images/xis-ou-bola-profile.webp';
import type { Language } from './languages.ts';

type AppTexts = {
  /** What it is, in a few words. */
  line: string;
  lead: string;
  features: { title: string; text: string }[];
  canvasAlt: string;
  profileText: string;
  profileAlt: string;
};

export type StudioApp = {
  /** Its path on this site, where its card and pages are too. */
  id: string;
  name: string;
  color: string;
  marble: ImageMetadata;
  canvas: ImageMetadata;
  profile: ImageMetadata;
  texts: Record<Language, AppTexts>;
};

export const APPS: StudioApp[] = [
  {
    id: 'pipoca',
    name: 'Pipoca',
    color: '#1d4b9e',
    marble: pipocaMarble,
    canvas: pipocaCanvas,
    profile: pipocaProfile,
    texts: {
      'pt-BR': {
        line: 'A sua lista de filmes',
        lead: 'Anote o que você viu, dê estrelas e descubra o que os seus amigos andam assistindo.',
        features: [
          {
            title: 'Já vi e quero ver',
            text: 'Duas listas: uma com os filmes que você viu, outra com os que não quer esquecer.',
          },
          {
            title: 'De 1 a 5 estrelas',
            text: 'Diga o que achou de cada filme. Dá para mudar depois.',
          },
          {
            title: 'A lista dos amigos',
            text: 'Veja o que eles viram e quantas estrelas deram, para escolher o próximo.',
          },
        ],
        canvasAlt: 'O Pipoca aberto: a lista de filmes vistos, com as estrelas de cada um',
        profileText:
          'Os últimos filmes que você viu, com as suas estrelas, para quem passar por lá.',
        profileAlt: 'A caixa do Pipoca no perfil, com os últimos filmes vistos',
      },
      en: {
        line: 'Your film list',
        lead: 'Write down what you’ve seen, give it stars and find out what your friends are watching.',
        features: [
          {
            title: 'Seen and to see',
            text: 'Two lists: one for the films you’ve seen, one for those you don’t want to forget.',
          },
          {
            title: 'One to five stars',
            text: 'Say what you thought of each film. You can change it later.',
          },
          {
            title: 'Your friends’ lists',
            text: 'See what they watched and how they rated it, then pick your next one.',
          },
        ],
        canvasAlt: 'Pipoca open: the list of films seen, each with its stars',
        profileText: 'The last films you saw, with your stars, for anyone who drops by.',
        profileAlt: 'The Pipoca box on a profile, with the last films seen',
      },
    },
  },
  {
    id: 'mimos',
    name: 'Mimos',
    color: '#c23468',
    marble: mimosMarble,
    canvas: mimosCanvas,
    profile: mimosProfile,
    texts: {
      'pt-BR': {
        line: 'Presentes para os amigos',
        lead: 'Uma rosa, um ursinho, um brigadeiro: mande um mimo para quem está precisando.',
        features: [
          {
            title: 'Oito mimos',
            text: 'Rosa, ursinho, bolo, brigadeiros, café, girassol, estrela e balão.',
          },
          {
            title: 'Com um bilhete',
            text: 'Escreva algumas palavras para ir junto com o presente.',
          },
          {
            title: 'Na estante',
            text: 'Os mimos que você ganha ficam guardados, com o nome de quem mandou.',
          },
        ],
        canvasAlt: 'O Mimos aberto: os presentes para escolher e os que já chegaram',
        profileText:
          'Os mimos que você ganhou ficam em exposição, e quem visita pode mandar outro.',
        profileAlt: 'A caixa do Mimos no perfil, com os presentes recebidos',
      },
      en: {
        line: 'Gifts for your friends',
        lead: 'A rose, a teddy bear, a brigadeiro: send a treat to someone who needs one.',
        features: [
          {
            title: 'Eight treats',
            text: 'A rose, a teddy bear, a cake, brigadeiros, coffee, a sunflower, a star and a balloon.',
          },
          { title: 'With a note', text: 'Write a few words to go along with the gift.' },
          {
            title: 'On the shelf',
            text: 'The treats you get are kept, with the name of whoever sent them.',
          },
        ],
        canvasAlt: 'Mimos open: the gifts to choose from and those already received',
        profileText: 'The treats you’ve been given are on show, and visitors can send another.',
        profileAlt: 'The Mimos box on a profile, with the gifts received',
      },
    },
  },
  {
    id: 'quem-me-conhece',
    name: 'Quem Me Conhece?',
    color: '#6334a6',
    marble: quemMeConheceMarble,
    canvas: quemMeConheceCanvas,
    profile: quemMeConheceProfile,
    texts: {
      'pt-BR': {
        line: 'Um quiz sobre você',
        lead: 'Crie cinco perguntas sobre você e descubra quais amigos te conhecem de verdade.',
        features: [
          {
            title: 'Cinco perguntas',
            text: 'Você escreve as perguntas, a resposta certa e duas erradas para confundir.',
          },
          { title: 'Convide a turma', text: 'Escolha os amigos e chame todos para responder.' },
          {
            title: 'O ranking',
            text: 'Quem acertou mais fica em primeiro. Prepare-se para surpresas.',
          },
        ],
        canvasAlt: 'O Quem Me Conhece? aberto: o ranking dos amigos e as cinco perguntas',
        profileText: 'Quem visita o seu perfil vê o convite para responder o seu quiz.',
        profileAlt: 'A caixa do Quem Me Conhece? no perfil',
      },
      en: {
        line: 'A quiz about you',
        lead: 'Make up five questions about yourself and find out which friends really know you.',
        features: [
          {
            title: 'Five questions',
            text: 'You write the questions, the right answer and two wrong ones to throw them off.',
          },
          { title: 'Call the gang', text: 'Pick your friends and invite them all to answer.' },
          {
            title: 'The ranking',
            text: 'Whoever got the most right comes first. Be ready for surprises.',
          },
        ],
        canvasAlt: 'Quem Me Conhece? open: the ranking of friends and the five questions',
        profileText: 'Visitors to your profile see an invitation to take your quiz.',
        profileAlt: 'The Quem Me Conhece? box on a profile',
      },
    },
  },
  {
    id: 'xis-ou-bola',
    name: 'Xis ou Bola',
    color: '#2a7534',
    marble: xisOuBolaMarble,
    canvas: xisOuBolaCanvas,
    profile: xisOuBolaProfile,
    texts: {
      'pt-BR': {
        line: 'O jogo da velha, a dois',
        lead: 'Desafie um amigo, jogue na sua vez e mostre quem manda no tabuleiro.',
        features: [
          {
            title: 'Sem pressa',
            text: 'Faça a sua jogada e volte mais tarde: a partida espera a vez de cada um.',
          },
          {
            title: 'Várias partidas',
            text: 'Jogue com vários amigos ao mesmo tempo, uma com cada.',
          },
          {
            title: 'O placar',
            text: 'Vitórias, derrotas e empates ficam contados. Revanche é sempre bem-vinda.',
          },
        ],
        canvasAlt: 'O Xis ou Bola aberto: uma partida em andamento no tabuleiro',
        profileText: 'O seu placar fica à vista, com o botão para quem quiser desafiar você.',
        profileAlt: 'A caixa do Xis ou Bola no perfil, com o placar',
      },
      en: {
        line: 'Noughts and crosses for two',
        lead: 'Challenge a friend, play when it’s your turn and show who rules the board.',
        features: [
          {
            title: 'No rush',
            text: 'Make your move and come back later: the game waits for each player’s turn.',
          },
          {
            title: 'Many games',
            text: 'Play several friends at the same time, one game with each.',
          },
          {
            title: 'The score',
            text: 'Wins, losses and draws are all counted. Rematches are always welcome.',
          },
        ],
        canvasAlt: 'Xis ou Bola open: a game in progress on the board',
        profileText: 'Your score is on show, with a button for anyone who wants to challenge you.',
        profileAlt: 'The Xis ou Bola box on a profile, with the score',
      },
    },
  },
];
