import { readFile } from 'node:fs/promises';
import { JoinOutcome, Role, SectionMode, VoteOutcome } from '@orkult/contracts/communities';
import { communities as sampleCommunities } from './communities.ts';
import { communities } from './services.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Communities with their photo, members, moderators, forum, polls and events, a request waiting
 * and a transfer not yet answered, all through the calls the site makes. A community its owner
 * already has by that name is left as it is.
 */
export async function addCommunities(id: (key: string) => string): Promise<void> {
  for (const sample of sampleCommunities) {
    const owner = id(sample.owner);
    if (await alreadyOwns(owner, sample.name)) continue;

    const { outcome } = await communities.createCommunity({
      ownerId: owner,
      draft: {
        name: sample.name,
        description: sample.description,
        category: sample.category,
        language: sample.language,
        country: sample.country,
        access: sample.access,
        emailDomain: sample.emailDomain ?? '',
        content: sample.content,
        sections: {
          forum: sample.sections?.forum ?? SectionMode.SECTION_MODE_SHOWN,
          polls: sample.sections?.polls ?? SectionMode.SECTION_MODE_SHOWN,
          events: sample.sections?.events ?? SectionMode.SECTION_MODE_SHOWN,
        },
        news: sample.newsKeywords !== undefined,
        newsKeywords: sample.newsKeywords ?? '',
        membersMessage: sample.membersMessage ?? false,
        anonymousPosts: true,
        htmlFormatting: false,
      },
    });
    if (outcome?.$case !== 'created')
      throw new Error(`${sample.owner} could not make ${sample.name}: ${JSON.stringify(outcome)}`);
    const communityId = outcome.value.id;

    const image = await readFile(new URL(`../communities/${sample.photo}`, import.meta.url));
    const photo = await communities.setPhoto({ ownerId: owner, communityId, image });
    if (photo.outcome?.$case !== 'photo') throw new Error(`${sample.name} has no photo`);

    for (const member of sample.members) await join(id(member), communityId, owner);
    for (const moderator of sample.moderators ?? []) {
      const set = await communities.setRole({
        viewerId: owner,
        communityId,
        memberId: id(moderator),
        role: Role.ROLE_MODERATOR,
      });
      if (set.outcome?.$case !== 'done') throw new Error(`${moderator} is no moderator`);
    }
    for (const waiting of sample.waiting ?? []) {
      const asked = await communities.join({ userId: id(waiting), communityId });
      if (asked.outcome !== JoinOutcome.JOIN_OUTCOME_REQUESTED)
        throw new Error(`${waiting} could not ask to join ${sample.name}`);
    }

    for (const topic of sample.topics ?? []) {
      const [first, ...replies] = topic.posts;
      if (!first) continue;
      const created = await communities.createTopic({
        communityId,
        authorId: id(topic.author),
        title: topic.title,
        body: first.body,
        anonymous: first.anonymous ?? false,
      });
      if (created.outcome?.$case !== 'created')
        throw new Error(`${topic.author} could not open "${topic.title}"`);
      for (const { author, body, anonymous = false } of replies) {
        const posted = await communities.reply({
          topicId: created.outcome.value.id,
          authorId: id(author),
          body,
          anonymous,
        });
        if (posted.outcome?.$case !== 'posted')
          throw new Error(`${author} could not reply in "${topic.title}"`);
      }
    }

    for (const poll of sample.polls ?? []) {
      const created = await communities.createPoll({
        communityId,
        authorId: id(poll.author),
        question: poll.question,
        description: poll.description ?? '',
        options: poll.options.map((text) => ({ text, image: Buffer.alloc(0) })),
        multiple: poll.multiple ?? false,
        openToAll: false,
        endsAt: poll.endsInDays === undefined ? undefined : atHour(poll.endsInDays, 23),
      });
      if (created.outcome?.$case !== 'created')
        throw new Error(`${poll.author} could not ask "${poll.question}"`);
      for (const { voter, options } of poll.votes) {
        const { outcome: voted } = await communities.vote({
          pollId: created.outcome.value.id,
          voterId: id(voter),
          options,
          visible: true,
        });
        if (voted !== VoteOutcome.VOTE_OUTCOME_COUNTED)
          throw new Error(`${voter} could not vote in "${poll.question}"`);
      }
    }

    for (const event of sample.events ?? []) {
      const created = await communities.createEvent({
        communityId,
        authorId: id(event.author),
        title: event.title,
        description: event.description,
        place: event.place,
        startsAt: atHour(event.inDays, event.hour),
      });
      if (created.outcome?.$case !== 'created')
        throw new Error(`${event.author} could not make "${event.title}"`);
    }

    if (sample.offeredTo) {
      const offered = await communities.offerOwnership({
        ownerId: owner,
        communityId,
        toId: id(sample.offeredTo),
      });
      if (offered.outcome?.$case !== 'offered')
        throw new Error(`${sample.name} could not be offered to ${sample.offeredTo}`);
    }
  }
}

async function alreadyOwns(ownerId: string, name: string): Promise<boolean> {
  for (let page = 1; ; page++) {
    const { communities: listed } = await communities.listCommunitiesOf({ userId: ownerId, page });
    if (listed.some(({ community }) => community?.name === name)) return true;
    if (listed.length === 0) return false;
  }
}

/** Joins, and in a moderated community the owner accepts at once. */
async function join(userId: string, communityId: string, ownerId: string): Promise<void> {
  const { outcome } = await communities.join({ userId, communityId });
  if (outcome === JoinOutcome.JOIN_OUTCOME_JOINED) return;
  if (outcome === JoinOutcome.JOIN_OUTCOME_REQUESTED) {
    const { answered } = await communities.answerJoinRequests({
      communityId,
      viewerId: ownerId,
      userIds: [userId],
      accept: true,
    });
    if (answered) return;
  }
  throw new Error(`${userId} could not join ${communityId}: ${outcome}`);
}

/** Days from now at a whole hour, as a person would set an event. */
function atHour(days: number, hour: number): number {
  const day = new Date(Date.now() + days * DAY_MS);
  day.setHours(hour, 0, 0, 0);
  return day.getTime();
}
