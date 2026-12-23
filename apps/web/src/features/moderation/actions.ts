'use server';

import { status } from '@grpc/grpc-js';
import { MAX_REPORT_DETAILS_LENGTH } from '@orkult/contracts/moderation-rules';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read } from '@/lib/read-form.ts';
import { apps } from '@/server/apps.ts';
import { chat } from '@/server/chat.ts';
import { communities } from '@/server/communities.ts';
import { media } from '@/server/media.ts';
import { profiles } from '@/server/profiles.ts';
import { reportLink } from './links.ts';
import { reasonsOf, reportedKindOf } from './reasons.ts';

export type ReportFormState = { error?: 'noReason' | 'notReported' | 'tryAgain'; details?: string };

/**
 * "enviar" of "denunciar abuso". Whoever reports is whoever is signed in; the service checks they
 * may see what they report, and keeps them out of what the author can learn.
 */
export async function sendReport(_: ReportFormState, form: FormData): Promise<ReportFormState> {
  const { account } = await requirePerson();
  const kind = reportedKindOf(read(form, 'kind'));
  const id = read(form, 'id');
  const details = read(form, 'details').slice(0, MAX_REPORT_DETAILS_LENGTH);
  const reason =
    kind && reasonsOf(kind).find((each) => String(each.reason) === read(form, 'reason'));
  if (!kind || !reason) return { error: 'noReason', details };
  const reporterId = account.userId;
  const report = { reason: reason.reason, details };
  let reported: boolean;
  try {
    ({ reported } = await (() => {
      switch (kind) {
        case 'profile':
          return profiles().reportProfile({ reporterId, profileId: id, ...report });
        case 'community':
          return communities().reportCommunity({ reporterId, communityId: id, ...report });
        case 'photo':
          return media().reportPhoto({ reporterId, photoId: id, ...report });
        case 'chat':
          return chat().reportConversation({ reporterId, withId: id, ...report });
        case 'app':
          return apps().reportApp({ reporterId, appId: id, ...report });
      }
    })());
  } catch (error) {
    switch ((error as { code?: unknown }).code) {
      // An id that cannot be one: there is nothing to report.
      case status.INVALID_ARGUMENT:
        return { error: 'notReported', details };
      case status.UNAVAILABLE:
      case status.DEADLINE_EXCEEDED:
        return { error: 'tryAgain', details };
      default:
        throw error;
    }
  }
  if (!reported) return { error: 'notReported', details };
  redirect(reportLink(kind, id, { sent: true }));
}
