/** The phrases one can pick instead of writing [inferred: of those of 2008 only one is known]. */
export const READY_TEASERS = ['adorable', 'smile', 'coffee', 'crime', 'dance'] as const;

export function teaserLink(uid: string): string {
  return `/teaser?uid=${uid}`;
}
