/** What a friend shows in the chat. */
export type PresenceName = 'available' | 'away' | 'busy' | 'offline';
/** What the person chose under their name. */
export type ChoiceName = 'available' | 'busy' | 'offline';

export const CHOICES: ChoiceName[] = ['available', 'busy', 'offline'];

/** Someone in the chat, as the page shows them. */
export type ChatPerson = {
  userId: string;
  firstName: string;
  name: string;
  /** The small photo, when there is one. */
  photo?: string;
};

export type ChatFriend = ChatPerson & { presence: PresenceName };

/** GET /api/chat/friends */
export type FriendsAnswer = {
  choice: ChoiceName;
  online: ChatFriend[];
  /** Who wrote something not seen yet, newest first. */
  unread: ChatPerson[];
};

/** POST /api/chat/here */
export type HereAnswer = { choice: ChoiceName; presence: PresenceName };

export type ChatLine = { number: number; authorId: string; html: string; sentAt: number };

/** GET /api/chat/lines?with= , with "before" or "after" */
export type LinesAnswer = {
  person?: ChatPerson;
  lines: ChatLine[];
  /** Going back, there is more; going forward, there is more. */
  more: boolean;
};

/** POST /api/chat/send */
export type SendAnswer =
  { sent: ChatLine } | { denied: 'empty' | 'tooLong' | 'notFriends' } | { waitSeconds: number };
