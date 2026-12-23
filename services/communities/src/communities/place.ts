import { ContentDenial, Standing } from '@orkult/contracts/communities';
import type { Pool, PoolClient } from 'pg';
import { COMMUNITY_COLUMNS, type CommunityRow, type RoleName, type SectionKey } from './rows.js';

/**
 * Holds the community's row until the transaction ends. Whatever changes members, requests or
 * links of a community holds it first, and only then their rows: always in this order, two such
 * changes wait for each other instead of locking each other out. A person's own lock, when
 * needed, comes before it.
 */
export async function holdCommunity(transaction: PoolClient, communityId: string): Promise<void> {
  await transaction.query('SELECT FROM communities WHERE id = $1 FOR NO KEY UPDATE', [communityId]);
}

/** A community and where someone stands in it. */
export type Place = {
  community: CommunityRow;
  role?: RoleName;
  requested: boolean;
  banned: boolean;
};

/**
 * The community and the viewer's role in it. With `holdMembership`, inside a transaction, the
 * viewer's row of member is held until the end, so they neither leave nor are erased meanwhile:
 * what they write is written by a member.
 */
export async function placeOf(
  database: Pool | PoolClient,
  communityId: string,
  viewerId: string | undefined,
  holdMembership = false,
): Promise<Place | undefined> {
  const { rows } = await database.query<CommunityRow>(
    `SELECT ${COMMUNITY_COLUMNS} FROM communities WHERE id = $1`,
    [communityId],
  );
  const community = rows[0];
  if (!community) return undefined;
  if (!viewerId) return { community, requested: false, banned: false };
  const [member, request, ban] = await Promise.all([
    database.query<{ role: RoleName }>(
      `SELECT role FROM members WHERE community_id = $1 AND user_id = $2
       ${holdMembership ? 'FOR SHARE' : ''}`,
      [communityId, viewerId],
    ),
    database.query('SELECT FROM join_requests WHERE community_id = $1 AND user_id = $2', [
      communityId,
      viewerId,
    ]),
    database.query('SELECT FROM bans WHERE community_id = $1 AND user_id = $2', [
      communityId,
      viewerId,
    ]),
  ]);
  return {
    community,
    role: member.rows[0]?.role,
    requested: request.rowCount === 1,
    banned: ban.rowCount === 1,
  };
}

export function standingOf({ role, requested, banned }: Place): Standing {
  if (role === 'owner') return Standing.STANDING_OWNER;
  if (role === 'co-owner') return Standing.STANDING_CO_OWNER;
  if (role === 'moderator') return Standing.STANDING_MODERATOR;
  if (role === 'member') return Standing.STANDING_MEMBER;
  if (banned) return Standing.STANDING_BANNED;
  return requested ? Standing.STANDING_REQUESTED : Standing.STANDING_OUTSIDE;
}

/** Content for members only is seen by them alone; the rest by anyone signed in. */
export function seesContent({ community, role }: Place): boolean {
  return community.content === 'everyone' || role !== undefined;
}

/** The owner, a co-owner or a moderator. */
export function moderates({ role }: Place): boolean {
  return role !== undefined && role !== 'member';
}

/** The owner or a co-owner: who edits the community. */
export function owns({ role }: Pick<Place, 'role'>): boolean {
  return role === 'owner' || role === 'co-owner';
}

/** Why this viewer may not read a section, or undefined when they may. */
export function readDenial(place: Place | undefined, section: SectionKey) {
  if (!place) return ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;
  if (place.community[section] === 'off') return ContentDenial.CONTENT_DENIAL_SECTION_OFF;
  if (!seesContent(place)) return ContentDenial.CONTENT_DENIAL_NOT_MEMBER;
  return undefined;
}

/** Why this viewer may not write in a section, or undefined when they may: members only. */
export function writeDenial(place: Place | undefined, section: SectionKey) {
  return (
    readDenial(place, section) ??
    (place?.role ? undefined : ContentDenial.CONTENT_DENIAL_NOT_MEMBER)
  );
}
