/** The page of one feed of a profile, with its newest items. */
export function feedLink(uid: string, feedId: string): string {
  return `/feed?uid=${uid}&id=${feedId}`;
}
