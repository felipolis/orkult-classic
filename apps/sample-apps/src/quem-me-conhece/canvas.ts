import type { Orkult, Person } from '@orkult/app-sdk';
import '../shared/app.css';
import './quem-me-conhece.css';
import {
  type App,
  firstName,
  note,
  parsed,
  personLink,
  photoOf,
  problemOf,
  startApp,
} from '../shared/app.ts';
import { type Child, h, show } from '../shared/dom.ts';
import { friendPicker } from '../shared/friend-picker.ts';
import {
  isQuiz,
  isResult,
  MOST_TEXT,
  OPTIONS,
  QUESTIONS,
  QUIZ_KEY,
  type Quiz,
  type Result,
  resultKey,
  SUGGESTED,
  shuffled,
  verdict,
} from './quiz.ts';

/** Orkult limits invitations to ten friends at a time. */
const MOST_INVITED = 10;

const app = startApp();
if (app) void open(app);

/** The owner's own quiz, or the one of whoever's page this is, to answer. */
async function open(app: App, message?: HTMLElement): Promise<void> {
  const { orkult, root } = app;
  try {
    const [[viewer], [owner]] = await Promise.all([
      orkult.people('viewer'),
      orkult.people('owner'),
    ]);
    if (!viewer || !owner) throw new Error('No viewer or owner');
    const data = await orkult.getData('owner', [QUIZ_KEY]);
    const quiz = parsed(data[owner.userId]?.[QUIZ_KEY], isQuiz, null);
    if (viewer.userId === owner.userId) {
      if (quiz) await ownQuiz(app, owner, quiz, message);
      else editor(app, null, message);
    } else {
      await answering(app, viewer, owner, quiz);
    }
  } catch (error) {
    show(root, h('h1', {}, 'Quem Me Conhece?'), note(problemOf(error), true));
  }
}

/** The owner's quiz: who answered and how well, the questions, and inviting friends. */
async function ownQuiz(app: App, owner: Person, quiz: Quiz, message?: HTMLElement): Promise<void> {
  const { orkult, root } = app;
  const [friends, data] = await Promise.all([
    orkult.people('ownerFriends'),
    orkult.getData('ownerFriends', [resultKey(owner.userId)]),
  ]);
  const ranking = friends
    .flatMap((friend) => {
      const result = parsed(data[friend.userId]?.[resultKey(owner.userId)], isResult, null);
      return result ? [{ friend, result }] : [];
    })
    .sort((a, b) => b.result.score - a.result.score || a.result.at - b.result.at);
  const invite = h('div', { className: 'invite' });

  show(
    root,
    h('h1', {}, 'Quem Me Conhece?'),
    message,
    h('p', {}, `Seu quiz tem ${QUESTIONS} perguntas. Seus amigos respondem pelo seu perfil.`),
    h(
      'div',
      { className: 'actions top' },
      h(
        'button',
        {
          className: 'button',
          attrs: { type: 'button' },
          on: { click: () => inviteFriends(orkult, friends, invite) },
        },
        'chamar amigos',
      ),
      h(
        'button',
        {
          className: 'link-button',
          attrs: { type: 'button' },
          on: { click: () => editor(app, quiz) },
        },
        'refazer o quiz',
      ),
    ),
    invite,
    h('h2', {}, `Quem respondeu (${ranking.length})`),
    ranking.length === 0
      ? h('p', { className: 'muted' }, 'Ninguém respondeu ainda. Chame seus amigos!')
      : h(
          'ol',
          { className: 'rows ranking' },
          ...ranking.map(({ friend, result }, place) =>
            h(
              'li',
              {},
              h('span', { className: 'place' }, `${place + 1}º`),
              photoOf(friend, 32),
              h('span', { className: 'who' }, personLink(orkult, friend)),
              h('span', { className: 'score' }, `${result.score} de ${result.total}`),
              h('span', { className: 'muted' }, verdict(result)),
            ),
          ),
        ),
    h('h2', {}, 'Suas perguntas'),
    h(
      'ol',
      { className: 'questions' },
      ...quiz.questions.map((question) =>
        h(
          'li',
          {},
          h('strong', {}, question.text),
          h('span', { className: 'muted' }, ` ${question.options[question.answer]}`),
        ),
      ),
    ),
  );
}

/** Up to ten friends get a message of Orkult, written in the page's own box. */
function inviteFriends(orkult: Orkult, friends: Person[], into: HTMLElement): void {
  show(
    into,
    friendPicker({
      friends,
      most: MOST_INVITED,
      action: 'chamar',
      onPick: async (chosen) => {
        try {
          const sent = await orkult.sendMessage({
            recipientIds: chosen.map((friend) => friend.userId),
            title: 'Quanto você me conhece?',
            body: `Fiz um quiz no Quem Me Conhece? com ${QUESTIONS} perguntas sobre mim. Responde lá no meu perfil!`,
          });
          show(into, sent === 'sent' ? note('Convite enviado!') : null);
        } catch (error) {
          show(into, note(problemOf(error), true));
        }
      },
    }),
  );
}

/** Five questions, each with its right answer and two wrong ones; saving replaces the quiz. */
function editor(app: App, quiz: Quiz | null, message?: HTMLElement): void {
  const { orkult, root } = app;
  const problem = h('div');
  const form = h(
    'form',
    { className: 'editor', on: { submit: (event) => void save(event) } },
    ...Array.from({ length: QUESTIONS }, (_, index) => questionFields(index, quiz)),
    h(
      'div',
      { className: 'actions' },
      h('button', { className: 'button', attrs: { type: 'submit' } }, 'salvar quiz'),
      quiz &&
        h(
          'button',
          {
            className: 'link-button',
            attrs: { type: 'button' },
            on: { click: () => void open(app) },
          },
          'cancelar',
        ),
    ),
  );

  async function save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const fields = new FormData(form);
    const text = (name: string) => String(fields.get(name) ?? '').trim();
    const questions = Array.from({ length: QUESTIONS }, (_, index) => {
      const asked = text(`q${index}`) === 'outra' ? text(`own${index}`) : text(`q${index}`);
      return {
        text: asked,
        ...shuffled(text(`right${index}`), [text(`wrong${index}a`), text(`wrong${index}b`)]),
      };
    });
    const made: Quiz = { questions, madeAt: Date.now() };
    if (!isQuiz(made) || questions.some((q) => new Set(q.options).size < OPTIONS)) {
      show(problem, note('Preencha todas as perguntas, com três respostas diferentes.', true));
      return;
    }
    try {
      await orkult.setData(QUIZ_KEY, JSON.stringify(made));
    } catch (error) {
      show(problem, note(problemOf(error), true));
      return;
    }
    // Only a new quiz is news for the friends; a day's limit or updates turned off change nothing.
    if (!quiz)
      await orkult.postActivity('fez um quiz: quanto você me conhece?').catch(() => undefined);
    await open(app, note('Seu quiz foi salvo.'));
  }

  show(
    root,
    h('h1', {}, quiz ? 'Refazer o quiz' : 'Crie o seu quiz'),
    message,
    h(
      'p',
      { className: 'intro' },
      `Escolha ${QUESTIONS} perguntas sobre você e escreva a resposta certa e duas erradas. Seus amigos tentam acertar.`,
    ),
    problem,
    form,
  );
}

function questionFields(index: number, quiz: Quiz | null): HTMLElement {
  const old = quiz?.questions[index];
  const suggested = SUGGESTED.includes(old?.text ?? '') || !old;
  const chosen = old?.text ?? SUGGESTED[index] ?? '';
  const own = h('input', {
    attrs: {
      type: 'text',
      name: `own${index}`,
      maxlength: String(MOST_TEXT),
      placeholder: 'Escreva a sua pergunta',
      value: suggested ? undefined : chosen,
      'aria-label': `Pergunta ${index + 1}, escrita por você`,
    },
  });
  own.hidden = suggested;
  const select = h(
    'select',
    {
      attrs: { name: `q${index}`, 'aria-label': `Pergunta ${index + 1}` },
      on: {
        change: () => {
          own.hidden = select.value !== 'outra';
        },
      },
    },
    ...SUGGESTED.map((text) =>
      h(
        'option',
        { attrs: { value: text, selected: text === chosen && suggested ? '' : undefined } },
        text,
      ),
    ),
    h(
      'option',
      { attrs: { value: 'outra', selected: suggested ? undefined : '' } },
      'outra pergunta…',
    ),
  );
  const right = old?.options[old.answer];
  const wrong = old?.options.filter((_, option) => option !== old.answer) ?? [];
  const answer = (name: string, label: string, value: string | undefined): Child =>
    h(
      'label',
      { className: 'answer' },
      h('span', {}, label),
      h('input', { attrs: { type: 'text', name, maxlength: String(MOST_TEXT), value } }),
    );
  return h(
    'fieldset',
    { className: 'question' },
    h('legend', {}, `Pergunta ${index + 1}`),
    h('div', { className: 'field' }, select, own),
    h(
      'div',
      { className: 'answers' },
      answer(`right${index}`, 'certa', right),
      answer(`wrong${index}a`, 'errada', wrong[0]),
      answer(`wrong${index}b`, 'errada', wrong[1]),
    ),
  );
}

/**
 * Someone else's quiz: answered once, and the result kept by the friend who answered. The right
 * answers travel with the quiz, as they did in the apps of 2008 without a server of their own.
 */
async function answering(
  app: App,
  viewer: Person,
  owner: Person,
  quiz: Quiz | null,
): Promise<void> {
  const { orkult, root } = app;
  const title = h('h1', {}, `Quanto você conhece ${firstName(owner)}?`);
  if (!quiz) {
    show(root, title, h('p', {}, `${firstName(owner)} ainda não fez o quiz.`));
    return;
  }
  const key = resultKey(owner.userId);
  const before = parsed(
    (await orkult.getData('viewer', [key]))[viewer.userId]?.[key],
    isResult,
    null,
  );
  if (before) {
    show(root, title, resultBox(before, owner));
    return;
  }
  if (!viewer.hasApp) {
    show(
      root,
      title,
      note('Para responder, adicione o Quem Me Conhece? pelo diretório de aplicativos do orkult.'),
    );
    return;
  }
  const problem = h('div');
  const form = h(
    'form',
    { className: 'answering', on: { submit: (event) => void answer(event) } },
    ...quiz.questions.map((question, index) =>
      h(
        'fieldset',
        { className: 'question' },
        h('legend', {}, `${index + 1}. ${question.text}`),
        ...question.options.map((option, choice) =>
          h(
            'label',
            { className: 'choice' },
            h('input', { attrs: { type: 'radio', name: `a${index}`, value: String(choice) } }),
            ` ${option}`,
          ),
        ),
      ),
    ),
    h(
      'div',
      { className: 'actions' },
      h('button', { className: 'button', attrs: { type: 'submit' } }, 'ver resultado'),
    ),
  );

  async function answer(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const fields = new FormData(form);
    const chosen = quiz?.questions.map((_, index) => fields.get(`a${index}`)) ?? [];
    if (!quiz || chosen.some((choice) => choice === null)) {
      show(problem, note('Responda todas as perguntas.', true));
      return;
    }
    const score = quiz.questions.filter(
      (question, index) => Number(chosen[index]) === question.answer,
    ).length;
    const result: Result = { score, total: quiz.questions.length, at: Date.now() };
    try {
      await orkult.setData(key, JSON.stringify(result));
    } catch (error) {
      show(problem, note(problemOf(error), true));
      return;
    }
    show(root, title, resultBox(result, owner));
  }

  show(root, title, h('p', { className: 'intro' }, 'Uma chance só: escolha bem!'), problem, form);
}

function resultBox(result: Result, owner: Person): HTMLElement {
  return h(
    'div',
    { className: 'result' },
    h('p', { className: 'big' }, `Você acertou ${result.score} de ${result.total}`),
    h('p', {}, verdict(result)),
    h('p', { className: 'muted' }, `Seu resultado aparece no ranking de ${firstName(owner)}.`),
  );
}
