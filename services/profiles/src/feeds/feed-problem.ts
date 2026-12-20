/** Why a feed could not be read; each one is an error of the Help of June 2008. */
export class FeedProblem extends Error {
  constructor(readonly kind: 'invalid' | 'unreachable' | 'noContent') {
    super(kind);
  }
}
