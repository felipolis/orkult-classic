import {
  Access,
  type Card,
  type Community,
  ContentPrivacy,
  Role,
  SectionMode,
  type Sections,
} from '@orkult/contracts/communities';
import { photoPaths } from '@orkult/public-photos';

/** The bucket of the community photos, at the address /community-photos of the site. */
export const PHOTOS_BUCKET = 'community-photos';

export type AccessName = 'open' | 'moderated' | 'validated';
export type ContentName = 'everyone' | 'members';
export type SectionName = 'shown' | 'left only' | 'off';
export type RoleName = 'member' | 'moderator' | 'co-owner' | 'owner';

export const ACCESS_NAMES: Record<
  Exclude<Access, Access.ACCESS_UNSPECIFIED | Access.UNRECOGNIZED>,
  AccessName
> = {
  [Access.ACCESS_OPEN]: 'open',
  [Access.ACCESS_MODERATED]: 'moderated',
  [Access.ACCESS_VALIDATED]: 'validated',
};

export const CONTENT_NAMES: Record<
  Exclude<ContentPrivacy, ContentPrivacy.CONTENT_PRIVACY_UNSPECIFIED | ContentPrivacy.UNRECOGNIZED>,
  ContentName
> = {
  [ContentPrivacy.CONTENT_PRIVACY_EVERYONE]: 'everyone',
  [ContentPrivacy.CONTENT_PRIVACY_MEMBERS]: 'members',
};

export const SECTION_NAMES: Record<
  Exclude<SectionMode, SectionMode.SECTION_MODE_UNSPECIFIED | SectionMode.UNRECOGNIZED>,
  SectionName
> = {
  [SectionMode.SECTION_MODE_SHOWN]: 'shown',
  [SectionMode.SECTION_MODE_LEFT_ONLY]: 'left only',
  [SectionMode.SECTION_MODE_OFF]: 'off',
};

const ACCESS_OF: Record<AccessName, Access> = {
  open: Access.ACCESS_OPEN,
  moderated: Access.ACCESS_MODERATED,
  validated: Access.ACCESS_VALIDATED,
};
const CONTENT_OF: Record<ContentName, ContentPrivacy> = {
  everyone: ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
  members: ContentPrivacy.CONTENT_PRIVACY_MEMBERS,
};
const SECTION_OF: Record<SectionName, SectionMode> = {
  shown: SectionMode.SECTION_MODE_SHOWN,
  'left only': SectionMode.SECTION_MODE_LEFT_ONLY,
  off: SectionMode.SECTION_MODE_OFF,
};
export const ROLE_OF: Record<RoleName, Role> = {
  member: Role.ROLE_MEMBER,
  moderator: Role.ROLE_MODERATOR,
  'co-owner': Role.ROLE_CO_OWNER,
  owner: Role.ROLE_OWNER,
};

/** Who looks after a community, the longest in it first. No owner once they left Orkult. */
export type Keepers = { ownerId?: string; coOwnerIds: string[]; moderatorIds: string[] };

/** A community as Postgres keeps it. */
export type CommunityRow = {
  id: string;
  name: string;
  description: string;
  category: string;
  language: string;
  country: string;
  access: AccessName;
  emailDomain: string;
  content: ContentName;
  forum: SectionName;
  polls: SectionName;
  events: SectionName;
  news: boolean;
  newsKeywords: string;
  membersMessage: boolean;
  anonymousPosts: boolean;
  htmlFormatting: boolean;
  memberCount: number;
  photo: string | null;
  createdAt: Date;
  unsafe: boolean;
};

export const COMMUNITY_COLUMNS = `
  id::text, name, description, category, language, country, access,
  email_domain AS "emailDomain", content, forum, polls, events, news,
  news_keywords AS "newsKeywords", members_message AS "membersMessage",
  anonymous_posts AS "anonymousPosts", html_formatting AS "htmlFormatting", member_count AS "memberCount", photo, created_at AS "createdAt",
  unsafe`;

export type SectionKey = 'forum' | 'polls' | 'events';

export function sectionsOf(row: Pick<CommunityRow, SectionKey>): Sections {
  return {
    forum: SECTION_OF[row.forum],
    polls: SECTION_OF[row.polls],
    events: SECTION_OF[row.events],
  };
}

export function photoOf(photo: string | null): Card['photo'] {
  if (!photo) return undefined;
  const { photo: large, smallPhoto: small } = photoPaths(PHOTOS_BUCKET, photo);
  return { large, small };
}

export function communityOf(row: CommunityRow, keepers: Keepers): Community {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    language: row.language,
    country: row.country,
    access: ACCESS_OF[row.access],
    emailDomain: row.emailDomain,
    content: CONTENT_OF[row.content],
    sections: sectionsOf(row),
    news: row.news,
    newsKeywords: row.newsKeywords,
    membersMessage: row.membersMessage,
    anonymousPosts: row.anonymousPosts,
    htmlFormatting: row.htmlFormatting,
    ...keepers,
    memberCount: row.memberCount,
    photo: photoOf(row.photo),
    createdAt: row.createdAt.getTime(),
    unsafe: row.unsafe,
  };
}

export type CardRow = Pick<CommunityRow, 'id' | 'name' | 'memberCount' | 'photo' | 'unsafe'>;

export const CARD_COLUMNS = `c.id::text, c.name, c.member_count AS "memberCount", c.photo, c.unsafe`;

export function cardOf({ id, name, memberCount, photo, unsafe }: CardRow): Card {
  return { id, name, memberCount, photo: photoOf(photo), unsafe };
}
