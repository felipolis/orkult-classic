import { Action } from './generated/orkult/moderation/v1/moderation.js';
import { type Content, ContentKind } from './generated/orkult/moderation/v1/reports.js';
import type { ReportableKind } from './moderation-rules.js';

/** What the staff can do with each kind. */
const ACTIONS_OF: Record<ReportableKind, readonly Action[]> = {
  [ContentKind.CONTENT_KIND_PROFILE]: [
    Action.ACTION_MARK_UNSAFE,
    Action.ACTION_MARK_SAFE,
    Action.ACTION_SUSPEND,
    Action.ACTION_REMOVE_ACCOUNT,
  ],
  [ContentKind.CONTENT_KIND_COMMUNITY]: [
    Action.ACTION_REMOVE,
    Action.ACTION_MARK_UNSAFE,
    Action.ACTION_MARK_SAFE,
    Action.ACTION_SUSPEND,
    Action.ACTION_REMOVE_ACCOUNT,
  ],
  [ContentKind.CONTENT_KIND_PHOTO]: [
    Action.ACTION_REMOVE,
    Action.ACTION_MARK_UNSAFE,
    Action.ACTION_MARK_SAFE,
    Action.ACTION_SUSPEND,
    Action.ACTION_REMOVE_ACCOUNT,
  ],
  [ContentKind.CONTENT_KIND_SCRAP]: [
    Action.ACTION_REMOVE,
    Action.ACTION_SUSPEND,
    Action.ACTION_REMOVE_ACCOUNT,
  ],
  [ContentKind.CONTENT_KIND_TOPIC]: [
    Action.ACTION_REMOVE,
    Action.ACTION_SUSPEND,
    Action.ACTION_REMOVE_ACCOUNT,
  ],
  [ContentKind.CONTENT_KIND_CONVERSATION]: [Action.ACTION_SUSPEND, Action.ACTION_REMOVE_ACCOUNT],
  // Removing an app takes it off the air for everyone.
  [ContentKind.CONTENT_KIND_APP]: [Action.ACTION_REMOVE],
};

/** What falls on the author, not on the content. */
const ON_THE_AUTHOR: readonly Action[] = [Action.ACTION_SUSPEND, Action.ACTION_REMOVE_ACCOUNT];

/**
 * What the staff can do about this content. A case may be left without its author: then nothing
 * can fall on them, and a profile went with them. Any case can be dismissed.
 */
export function actionsFor({ kind, authorId }: Pick<Content, 'kind' | 'authorId'>): Action[] {
  const actions = ACTIONS_OF[kind as ReportableKind];
  if (authorId) return [...actions, Action.ACTION_DISMISS];
  if (kind === ContentKind.CONTENT_KIND_PROFILE) return [Action.ACTION_DISMISS];
  return [...actions.filter((action) => !ON_THE_AUTHOR.includes(action)), Action.ACTION_DISMISS];
}
