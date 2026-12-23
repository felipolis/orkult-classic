import 'server-only';
import { type Group, StarterGroup } from '@orkult/contracts/friends';
import type { getTranslations } from 'next-intl/server';

const STARTER_KEYS: Partial<Record<StarterGroup, string>> = {
  [StarterGroup.STARTER_GROUP_BEST_FRIENDS]: 'bestFriends',
  [StarterGroup.STARTER_GROUP_FAMILY]: 'family',
  [StarterGroup.STARTER_GROUP_FRIENDS]: 'friends',
  [StarterGroup.STARTER_GROUP_SCHOOL]: 'school',
  [StarterGroup.STARTER_GROUP_WORK]: 'work',
};

type GroupsTranslations = Awaited<ReturnType<typeof getTranslations<'Groups'>>>;

/** A group's own name, or the name of a starter group in the person's language. */
export function groupName(t: GroupsTranslations, group: Group): string {
  const key = STARTER_KEYS[group.starter];
  return key ? t(`starter.${key}` as Parameters<GroupsTranslations>[0]) : group.name;
}
