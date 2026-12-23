import { Injectable } from '@nestjs/common';
import { Relation } from '@orkult/contracts/friends';
import type { Page, Profile } from '@orkult/contracts/profiles';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { audiences, type OuterAudience } from '../general/fields.js';
import type { GeneralView } from '../general/profiles.service.js';
import { announceSearchable } from '../search/searchable.js';

/** How an owner set up the page, as the general table keeps it. */
type PageRow = {
  audience: OuterAudience;
  showsPhotos: boolean;
  showsVideos: boolean;
  birthdayReminders: boolean;
  boxes: string[];
};

const COLUMNS = {
  audience: 'page_audience',
  showsPhotos: 'shows_photos',
  showsVideos: 'shows_videos',
  birthdayReminders: 'birthday_reminders',
  boxes: 'boxes',
} as const satisfies Record<keyof PageRow, string>;

const SELECT_PAGE = Object.entries(COLUMNS)
  .map(([name, column]) => `${column} AS "${name}"`)
  .join(', ');

/** Who sees the whole profile, which boxes it shows and in what order. */
@Injectable()
export class PageService {
  constructor(private readonly pool: Pool) {}

  async read(ownerId: string): Promise<PageRow | undefined> {
    const { rows } = await this.pool.query<PageRow>(
      `SELECT ${SELECT_PAGE} FROM general WHERE user_id = $1 AND NOT removed`,
      [ownerId],
    );
    return rows[0];
  }

  /** Changes what is given and leaves the rest as it was. */
  async update(
    ownerId: string,
    change: { [Name in keyof PageRow]?: PageRow[Name] | undefined },
  ): Promise<void> {
    const given = (Object.keys(COLUMNS) as (keyof PageRow)[]).filter(
      (name) => change[name] !== undefined,
    );
    if (given.length === 0) return;
    const assignments = given.map((name, index) => `${COLUMNS[name]} = $${index + 2}`).join(', ');
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        `UPDATE general SET ${assignments} WHERE user_id = $1`,
        [ownerId, ...given.map((name) => change[name])],
      );
      // Whom the whole profile is for also says what the search may know of it.
      if (rowCount && change.audience) await announceSearchable(transaction, ownerId);
    });
  }
}

/** The page as this relation gets it: only the owner learns the settings behind it. */
export function pageFor(relation: Relation, row: PageRow): Page {
  const { audience, birthdayReminders, ...shown } = row;
  return {
    ...shown,
    ...(relation === Relation.RELATION_SELF
      ? { ownAudience: audiences[audience], ownBirthdayReminders: birthdayReminders }
      : {}),
  };
}

/**
 * What stays public whatever the owner chose (Help, March 2008): the photo, "quem sou eu", age,
 * birthday, place and relationship, each still under a key of its own where it has one.
 */
export function reducedProfile(general: GeneralView, { fields }: Pick<Profile, 'fields'>): Profile {
  return {
    ...general,
    fans: 0,
    fields: fields.filter(({ name }) => name === 'aboutMe'),
    ownKeys: [],
    feeds: [],
    page: undefined,
    reduced: true,
  };
}
