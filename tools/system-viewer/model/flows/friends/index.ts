import addFriend from './add-friend.ts';
import friendGroups from './friend-groups.ts';
import ignoreUser from './ignore-user.ts';
import undoFriendship from './undo-friendship.ts';
import viewFriends from './view-friends.ts';

export const flows = [addFriend, viewFriends, friendGroups, ignoreUser, undoFriendship];
