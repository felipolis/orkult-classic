import { Action } from './generated/orkult/moderation/v1/moderation.js';
import { ContentKind } from './generated/orkult/moderation/v1/reports.js';
import type { ReportableKind } from './moderation-rules.js';

/** What the staff can do with each kind. Every kind can also be dismissed. */
export const ACTIONS_OF: Record<ReportableKind, readonly Action[]> = {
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

/** What falls on the author, not on the content: a case without an author cannot have it. */
export const ON_THE_AUTHOR: readonly Action[] = [
  Action.ACTION_SUSPEND,
  Action.ACTION_REMOVE_ACCOUNT,
];
