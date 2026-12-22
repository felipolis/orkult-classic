import { AppState, CardDenial, ReviewOutcome } from '@orkult/contracts/apps';
import { STAFF } from './people.ts';
import { apps } from './services.ts';

/** The site of Marble Jar, the studio of the apps, as pnpm dev serves it: Orkult reads their cards from there. */
const SITE = 'http://127.0.0.1:4703';
/** The four apps of the studio, sent by Alice, its developer in Orkult. */
const STUDIO_APPS = ['quem-me-conhece', 'mimos', 'pipoca', 'xis-ou-bola'];
const DEVELOPER = 'alice';

type Addition = { person: string; app: string; stars?: number; comment?: string };

/** Who added what, and what some of them thought of it. */
const additions: Addition[] = [
  { person: 'alice', app: 'quem-me-conhece' },
  { person: 'alice', app: 'pipoca' },
  { person: 'alice', app: 'xis-ou-bola' },
  { person: 'ben', app: 'xis-ou-bola', stars: 5, comment: 'Ganhei da Alice duas vezes!' },
  { person: 'ben', app: 'mimos', stars: 4 },
  { person: 'chloe', app: 'mimos', stars: 5, comment: 'O ursinho é a coisa mais fofa.' },
  { person: 'chloe', app: 'pipoca', stars: 4, comment: 'Minha lista de filmes inteira aqui.' },
  { person: 'daniel', app: 'pipoca' },
  { person: 'grace', app: 'quem-me-conhece', stars: 3 },
  { person: 'isla', app: 'mimos' },
];

/**
 * The four apps of Marble Jar, sent by Alice and approved by Lu of the staff, then added by some of her
 * friends. The cards are read from the site of the apps, so it must be running (pnpm dev runs it).
 * A second run finds them sent and approved, and adds nothing.
 */
export async function addApps(id: (key: string) => string): Promise<void> {
  const appIds = new Map<string, string>();
  for (const app of STUDIO_APPS) {
    appIds.set(app, await approvedApp(id(DEVELOPER), id(STAFF), app));
  }

  for (const { person, app, stars, comment } of additions) {
    const appId = appIds.get(app) ?? '';
    const { denial } = await apps.addApp({
      userId: id(person),
      appId,
      onProfile: true,
      postsUpdates: true,
    });
    if (denial) throw new Error(`${person} could not add ${app}: ${denial}`);
    if (stars) {
      const rated = await apps.rateApp({
        userId: id(person),
        appId,
        stars,
        comment: comment ?? '',
      });
      if (rated.denial) throw new Error(`${person} could not rate ${app}: ${rated.denial}`);
    }
  }
}

/** The app of this card, sent by the developer and approved. */
async function approvedApp(developerId: string, staffId: string, app: string): Promise<string> {
  // The site of Marble Jar names as the developer whoever the address says.
  const cardUrl = `${SITE}/${app}/card.xml?developer=${developerId}`;
  const { outcome } = await apps.registerApp({ developerId, cardUrl });
  if (outcome?.$case === 'denial' && outcome.value !== CardDenial.CARD_DENIAL_ALREADY_REGISTERED) {
    throw new Error(
      outcome.value === CardDenial.CARD_DENIAL_UNREACHABLE
        ? `${cardUrl} did not answer: run this with pnpm dev, which serves Marble Jar`
        : `${cardUrl} was refused: ${outcome.value}`,
    );
  }
  const sent = (await apps.developerApps({ developerId })).apps.find(
    (each) => each.cardUrl === cardUrl,
  );
  const appId = sent?.card?.appId;
  if (!appId) throw new Error(`${cardUrl} was sent by someone else`);
  if (sent.card?.state !== AppState.APP_STATE_APPROVED) {
    const waiting = (await apps.pendingApps({})).apps.find((each) => each.card?.appId === appId);
    const { outcome } = await apps.reviewApp({
      appId,
      approved: true,
      refusal: '',
      staffId,
      sentAt: waiting?.sentAt ?? 0,
    });
    if (outcome !== ReviewOutcome.REVIEW_OUTCOME_REVIEWED) {
      throw new Error(`${app} could not be approved`);
    }
  }
  return appId;
}
