import banMember from './ban-member.ts';
import createCommunity from './create-community.ts';
import joinCommunity from './join-community.ts';
import replyTopic from './reply-topic.ts';
import transferOwnership from './transfer-ownership.ts';
import votePoll from './vote-poll.ts';

export const flows = [joinCommunity, replyTopic, createCommunity, votePoll, transferOwnership, banMember];
