'use server';

import { ReviewOutcome } from '@orkult/contracts/apps';
import { Action, DecideDenial } from '@orkult/contracts/moderation';
import { redirect } from 'next/navigation';
import { requireStaff } from '@/features/session/session.ts';
import { appsLink, caseLink } from '@/lib/links.ts';
import { moderation } from '@/server/services.ts';
import { unlessRefused } from '@/server/unless-refused.ts';
import { SUSPENSION_DAYS } from './suspension.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

// Whoever acts is whoever is signed in; Moderação asks Equipe again who that is.
// A case id that cannot be one, from a forged form, changes nothing.

export async function takeCase(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const caseId = String(form.get('case') ?? '');
  await unlessRefused(moderation().takeCase({ staffId: staff.memberId, caseId }));
  redirect(caseLink(caseId));
}

export async function releaseCase(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const caseId = String(form.get('case') ?? '');
  await unlessRefused(moderation().releaseCase({ staffId: staff.memberId, caseId }));
  redirect(caseLink(caseId));
}

export async function holdCase(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const caseId = String(form.get('case') ?? '');
  const held = form.get('held') === 'sim';
  await unlessRefused(moderation().holdCase({ staffId: staff.memberId, caseId, held }));
  redirect(caseLink(caseId));
}

export async function decide(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const caseId = String(form.get('case') ?? '');
  const action = Number(form.get('action'));
  if (!Object.values(Action).includes(action) || action === Action.ACTION_UNSPECIFIED) {
    redirect(caseLink(caseId, 'escolha'));
  }
  const days = SUSPENSION_DAYS.find((each) => String(each) === form.get('days'));
  if (action === Action.ACTION_SUSPEND && !days) redirect(caseLink(caseId, 'dias'));
  const answer = await unlessRefused(
    moderation().decide({
      staffId: staff.memberId,
      caseId,
      action,
      note: String(form.get('note') ?? '').slice(0, 1000),
      ...(action === Action.ACTION_SUSPEND && days
        ? { suspendUntil: new Date(Date.now() + days * DAY_MS) }
        : {}),
    }),
  );
  redirect(caseLink(caseId, answer?.denial === undefined ? undefined : denialName(answer.denial)));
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

/** "aprovar" or "recusar" an app. A refusal says why: its developer reads it. */
export async function reviewApp(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const appId = String(form.get('app') ?? '');
  const sentAt = Number(form.get('sent'));
  const approved = form.get('decision') === 'aprovar';
  const refusal = String(form.get('refusal') ?? '')
    .trim()
    .slice(0, 1000);
  if (!approved && !refusal) redirect(appsLink({ erro: 'motivo', app: appId }));
  const answer = await unlessRefused(
    moderation().reviewApp({ staffId: staff.memberId, appId, approved, refusal, sentAt }),
  );
  redirect(appsLink({ feito: doneOf(answer?.outcome, approved) }));
}

/** What the page says of a review, as Apps answered it. */
function doneOf(outcome: ReviewOutcome | undefined, approved: boolean): string {
  switch (outcome) {
    case ReviewOutcome.REVIEW_OUTCOME_REVIEWED:
      return approved ? 'aprovado' : 'recusado';
    case ReviewOutcome.REVIEW_OUTCOME_CHANGED:
      return 'mudou';
    default:
      return 'ja-decidido';
  }
}
