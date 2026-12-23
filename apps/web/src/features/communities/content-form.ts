import { ContentDenial } from '@orkult/contracts/communities';
import { read } from '@/lib/read-form.ts';

type ContentError = 'notMember' | 'sectionOff' | 'empty' | 'tooLong' | 'tooFast' | 'gone';
/** What a form of the forum, polls or events says after it is sent; some have a problem of their own. */
export type ContentFormState<Own extends string = never> = { error?: ContentError | Own };

const CONTENT_ERRORS: Partial<Record<ContentDenial, ContentError>> = {
  [ContentDenial.CONTENT_DENIAL_NOT_MEMBER]: 'notMember',
  [ContentDenial.CONTENT_DENIAL_SECTION_OFF]: 'sectionOff',
  [ContentDenial.CONTENT_DENIAL_EMPTY]: 'empty',
  [ContentDenial.CONTENT_DENIAL_TOO_LONG]: 'tooLong',
  [ContentDenial.CONTENT_DENIAL_TOO_FAST]: 'tooFast',
};

export type Denied = { $case: 'denial'; value: ContentDenial } | undefined;

export function failed(outcome: Denied): ContentFormState {
  return { error: (outcome && CONTENT_ERRORS[outcome.value]) ?? 'gone' };
}

/** The day and hour typed, as the time zone of the browser reads them; nothing when blank. */
export function momentOf(form: FormData, field: string): number | undefined {
  const value = Number(read(form, field));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}
