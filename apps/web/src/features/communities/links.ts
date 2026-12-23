/** The addresses of communities. 2008 had Community?cmm=, CommTopics, CommMsgs and the like. */

function withQuery(path: string, values: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== 1 && value !== '') query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** Someone's communities, or one's own; "comunidades em comum" with someone else. */
export function communitiesLink(uid?: string, options: { common?: boolean; page?: number } = {}) {
  return withQuery('/communities', {
    uid,
    tab: options.common ? 'common' : undefined,
    page: options.page,
  });
}

export const communityLink = (communityId: string) => `/community?cmm=${communityId}`;
export const createCommunityLink = '/community/create';
export const editCommunityLink = (communityId: string) => `/community/edit?cmm=${communityId}`;
export const transfersLink = '/communities/transfers';

export const membersLink = (communityId: string, page?: number) =>
  withQuery('/community/members', { cmm: communityId, page });
/** The page behind the icon (CommMemberManage of 2008), or its question before deleting. */
export const memberLink = (communityId: string, userId: string, confirm?: 'posts') =>
  withQuery('/community/member', { cmm: communityId, uid: userId, confirm });
export const bannedLink = (communityId: string, page?: number) =>
  withQuery('/community/banned', { cmm: communityId, page });
export const inviteLink = (communityId: string) => `/community/invite?cmm=${communityId}`;
export const requestsLink = (communityId: string) => `/community/requests?cmm=${communityId}`;
export const relatedLink = (communityId: string) => `/community/related?cmm=${communityId}`;
export const searchCommunityLink = (communityId: string, words: string, page?: number) =>
  withQuery('/community/search', { cmm: communityId, q: words, page });

export const forumLink = (communityId: string, page?: number) =>
  withQuery('/community/forum', { cmm: communityId, page });
export const newTopicLink = (communityId: string) => `/community/forum/new?cmm=${communityId}`;

/** A topic, from its first post, its last, or after or before one. */
export type TopicAt = 'last' | { after: string } | { before: string };

export function topicLink(topicId: string, at?: TopicAt): string {
  if (at === undefined) return `/community/topic?tid=${topicId}`;
  if (at === 'last') return `/community/topic?tid=${topicId}&at=last`;
  return 'after' in at
    ? `/community/topic?tid=${topicId}&after=${at.after}`
    : `/community/topic?tid=${topicId}&before=${at.before}`;
}

export const pollsLink = (communityId: string, page?: number) =>
  withQuery('/community/polls', { cmm: communityId, page });
export const pollLink = (pollId: string, page?: number) =>
  withQuery('/community/poll', { pid: pollId, page });
export const newPollLink = (communityId: string) => `/community/polls/new?cmm=${communityId}`;

export const eventsLink = (communityId: string, page?: number) =>
  withQuery('/community/events', { cmm: communityId, page });
export const eventLink = (eventId: string) => `/community/event?eid=${eventId}`;
export const editEventLink = (eventId: string) => `/community/event/edit?eid=${eventId}`;
export const newEventLink = (communityId: string) => `/community/events/new?cmm=${communityId}`;

export const validateLink = (communityId: string) => `/community/validate?cmm=${communityId}`;
