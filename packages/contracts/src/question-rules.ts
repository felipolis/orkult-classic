/**
 * Rules of "pergunte aos amigos" that the site and Recados check alike. The blogs of November
 * 2007 tell of the labels and of the two ways to ask, but of no number: all of these are inferred.
 */

/** As the scraps. */
export const MAX_QUESTION_LENGTH = 1_024;
export const MAX_ANSWER_LENGTH = 1_024;
export const MAX_LABEL_LENGTH = 40;
export const MAX_FRIENDS_CHOSEN = 50;
/** How many friends are told of a question asked among all of them. */
export const FRIENDS_TOLD = 10;
export const QUESTIONS_PER_DAY = 20;
/** They all come together under the question, so a page of questions stays of a size to read. */
export const MAX_ANSWERS = 50;
export const QUESTIONS_PER_PAGE = 10;

/** Lower case and without accents, so "Música" and "musica" are the same. */
export function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** The labels suggested from the words of a question; each language names them. */
const LABEL_WORDS = {
  food: 'restaurante receita comida comer jantar almoço pizza churrasco bolo restaurant recipe food eat dinner lunch cake',
  movies: 'filme cinema ator atriz serie novela movie film actor actress',
  music: 'musica banda cantor cantora disco violao guitarra music band singer album guitar song',
  books: 'livro autor romance leitura ler book author novel read',
  travel: 'viagem viajar praia hotel passagem ferias travel trip beach flight vacation',
  computers:
    'computador notebook internet programa impressora virus site computer laptop software printer website',
  games: 'jogo videogame console game',
  sports: 'futebol time academia corrida jogador esporte soccer football team gym running sport',
  health: 'medico dentista remedio dieta saude doctor dentist medicine diet health',
  studies:
    'faculdade escola prova curso vestibular professor estudar college school exam course teacher study',
  work: 'emprego trabalho entrevista curriculo chefe job work interview resume boss',
  shopping: 'comprar loja preco presente celular buy store price gift phone',
  parties: 'festa aniversario balada show party birthday club concert',
  love: 'namoro namorado namorada amor casamento encontro boyfriend girlfriend love wedding date',
  pets: 'cachorro gato veterinario filhote dog cat vet puppy kitten',
  home: 'casa apartamento aluguel mudança pedreiro house apartment rent plumber',
} as const;

export type LabelName = keyof typeof LABEL_WORDS;
export const LABEL_NAMES = Object.keys(LABEL_WORDS) as LabelName[];
const LABELS_SUGGESTED = 4;

/** The words of a text that say something: three letters or more, without the "s" of a plural. */
export function wordsOf(text: string): string[] {
  const words = plain(text).match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return [...new Set(words.map(singular).filter((word) => !EMPTY_WORDS.has(word)))];
}

/** What a question seems to be about: the labels with more of its words first. */
export function suggestLabels(question: string): LabelName[] {
  const asked = new Set(wordsOf(question));
  return LABEL_NAMES.map((name) => ({
    name,
    found: KNOWN_WORDS[name].filter((word) => asked.has(word)).length,
  }))
    .filter(({ found }) => found > 0)
    .toSorted((one, other) => other.found - one.found)
    .slice(0, LABELS_SUGGESTED)
    .map(({ name }) => name);
}

function singular(word: string): string {
  return word.length > 4 ? word.replace(/s$/, '') : word;
}

const EMPTY_WORDS = new Set(
  (
    'alguem algum alguma algun aqui aquele aquela bem boa bom cada com como dia dos ela ele ' +
    'essa esse esta este eu fazer foi isso mais meu minha muito nao nos onde para pela pelo pode ' +
    'por porque pra quais qual quando quanto que quem quero ser seu sua sabe sem sobre tem ter ' +
    'uma voce about and any anyone are best can could does for from good have how know like some ' +
    'someone that the there this what when where which who why with would you your'
  )
    .split(' ')
    .map(singular),
);

const KNOWN_WORDS = Object.fromEntries(
  LABEL_NAMES.map((name) => [name, LABEL_WORDS[name].split(' ').map(plain).map(singular)]),
) as Record<LabelName, string[]>;
