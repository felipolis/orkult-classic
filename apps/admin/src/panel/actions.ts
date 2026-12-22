'use server';

import { ReviewOutcome } from '@orkult/contracts/apps';
import { Action, DecideDenial } from '@orkult/contracts/moderation';
import { redirect } from 'next/navigation';
import { moderation } from '../server/services.ts';
import { readSettings } from '../server/settings.ts';
import { unlessInvalid } from '../server/unless-invalid.ts';
import { appsLink, caseLink } from './links.ts';
import { requireStaff } from './staff.ts';
import { SUSPENSION_DAYS } from './suspension.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The case page, whole. A form sent before the page's script loaded is answered with a plain
 * redirect, which Next does not give the panel's path: a whole address never loses it.
 */
const back = (caseId: string, error?: string) =>
  readSettings().SITE_URL + caseLink(caseId) + (error ? `&erro=${error}` : '');

// Whoever acts is whoever is signed in; Moderação asks Contas again whether they are of the staff.
// A case id that cannot be one, from a forged form, changes nothing.

export async function takeCase(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const caseId = String(form.get('case') ?? '');
  await unlessInvalid(moderation().takeCase({ staffId: staff.userId, caseId }));
  redirect(back(caseId));
}

export async function releaseCase(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const caseId = String(form.get('case') ?? '');
  await unlessInvalid(moderation().releaseCase({ staffId: staff.userId, caseId }));
  redirect(back(caseId));
}

export async function holdCase(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const caseId = String(form.get('case') ?? '');
  const held = form.get('held') === 'sim';
  await unlessInvalid(moderation().holdCase({ staffId: staff.userId, caseId, held }));
  redirect(back(caseId));
}

export async function decide(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const caseId = String(form.get('case') ?? '');
  const action = Number(form.get('action'));
  if (!Object.values(Action).includes(action) || action === Action.ACTION_UNSPECIFIED) {
    redirect(back(caseId, 'escolha'));
  }
  const days = SUSPENSION_DAYS.find((each) => String(each) === form.get('days'));
  if (action === Action.ACTION_SUSPEND && !days) redirect(back(caseId, 'dias'));
  const answer = await unlessInvalid(
    moderation().decide({
      staffId: staff.userId,
      caseId,
      action,
      note: String(form.get('note') ?? '').slice(0, 1000),
      ...(action === Action.ACTION_SUSPEND && days
        ? { suspendUntil: new Date(Date.now() + days * DAY_MS) }
        : {}),
    }),
  );
  redirect(back(caseId, answer?.denial === undefined ? undefined : denialName(answer.denial)));
}

function denialName(denial: DecideDenial): string {
  switch (denial) {
    case DecideDenial.DECIDE_DENIAL_NOT_TAKEN:
      return 'nao-pegou';
    case DecideDenial.DECIDE_DENIAL_ALREADY_DECIDED:
      return 'decidido';
    default:
      return 'nao-cabe';
  }
}

/**
 * "aprovar" or "recusar" an app. A refusal says why: its developer reads it. Answered with the
 * whole address of the page, as the case's forms are.
 */
export async function reviewApp(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const appId = String(form.get('app') ?? '');
  const sentAt = Number(form.get('sent'));
  const approved = form.get('decision') === 'aprovar';
  const refusal = String(form.get('refusal') ?? '')
    .trim()
    .slice(0, 1000);
  const page = (answer: Parameters<typeof appsLink>[0]) =>
    redirect(readSettings().SITE_URL + appsLink(answer));
  if (!approved && !refusal) page({ erro: 'motivo', app: appId });
  const answer = await unlessInvalid(
    moderation().reviewApp({ staffId: staff.userId, appId, approved, refusal, sentAt }),
  );
  page({ feito: doneOf(answer?.outcome, approved) });
}

/** What the page says of a review, as Apps answered it. */
function doneOf(outcome: ReviewOutcome | undefined, approved: boolean): string {
  switch (outcome) {
    case ReviewOutcome.REVIEW_OUTCOME_REVIEWED:
      return approved ? 'aprovado' : 'recusado';
    case ReviewOutcome.REVIEW_OUTCOME_CHANGED:
      return 'mudou';
    case ReviewOutcome.REVIEW_OUTCOME_OWN_APP:
      return 'e-seu';
    default:
      return 'ja-decidido';
  }
}
