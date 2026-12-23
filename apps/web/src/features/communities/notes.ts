/** What an action says on the page it leads to, as ?note= [the wording is inferred]. */
export const NOTES = [
  'joined',
  'requested',
  'tooMany',
  'left',
  'deleted',
  'notOwner',
  'notMember',
  'tooManyModerators',
  'offered',
  'owner',
  'notClaimed',
  'full',
  'bannedHere',
  'removed',
  'banned',
  'unbanned',
  'roleChanged',
  'tooManyCoOwners',
  'postsDeleted',
  'anonymousDeleted',
  'invited',
  'nobodyInvited',
  'invitedTooFast',
  'notAllowed',
  'relatedFull',
  'relatedGone',
  'spamReported',
  'spamRemoved',
] as const;
export type Note = (typeof NOTES)[number];

/** Notes that say something went wrong, shown in red. */
const PROBLEMS: ReadonlySet<Note> = new Set([
  'tooMany',
  'notOwner',
  'notMember',
  'tooManyModerators',
  'notClaimed',
  'full',
  'bannedHere',
  'tooManyCoOwners',
  'nobodyInvited',
  'invitedTooFast',
  'notAllowed',
  'relatedFull',
  'relatedGone',
]);

export function noteOf(value: string | undefined): Note | undefined {
  return NOTES.find((note) => note === value);
}

export function isProblem(note: Note): boolean {
  return PROBLEMS.has(note);
}

/** This page, saying the note once it opens. */
export function noted(link: string, note: Note): string {
  return `${link}${link.includes('?') ? '&' : '?'}note=${note}`;
}
