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
export const requestsLink = (communityId: string, page?: number) =>
  withQuery('/community/requests', { cmm: communityId, page });

export const forumLink = (communityId: string, page?: number) =>
  withQuery('/community/forum', { cmm: communityId, page });
export const newTopicLink = (communityId: string) => `/community/forum/new?cmm=${communityId}`;

/** A topic, from its first post, its last, or after or before one. */
export type TopicAt = 'last' | 'reported' | { after: string } | { before: string };

export function topicLink(topicId: string, at?: TopicAt): string {
  if (at === undefined) return `/community/topic?tid=${topicId}`;
  if (at === 'last') return `/community/topic?tid=${topicId}&at=last`;
  if (at === 'reported') return `/community/topic?tid=${topicId}&reported=1`;
  return 'after' in at
    ? `/community/topic?tid=${topicId}&after=${at.after}`
    : `/community/topic?tid=${topicId}&before=${at.before}`;
}

export const pollsLink = (communityId: string, page?: number) =>
  withQuery('/community/polls', { cmm: communityId, page });
export const pollLink = (pollId: string) => `/community/poll?pid=${pollId}`;
export const newPollLink = (communityId: string) => `/community/polls/new?cmm=${communityId}`;

export const eventsLink = (communityId: string, page?: number) =>
  withQuery('/community/events', { cmm: communityId, page });
export const newEventLink = (communityId: string) => `/community/events/new?cmm=${communityId}`;

export const validateLink = (communityId: string) => `/community/validate?cmm=${communityId}`;
