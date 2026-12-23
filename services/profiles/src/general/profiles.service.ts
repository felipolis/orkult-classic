import { Injectable } from '@nestjs/common';
import { Relation } from '@orkult/contracts/friends';
import {
  type Card,
  CreateProfileDenial,
  type Profile,
  UpdateGeneralDenial,
} from '@orkult/contracts/profiles';
import { ProfileEvent, type ProfileSearchable } from '@orkult/contracts/profiles-events';
import { photoPaths } from '@orkult/public-photos';
import { announce, inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { eraseCrushes } from '../crushes/crushes.service.js';
import { eraseFeeds } from '../feeds/feeds.service.js';
import { eraseFields } from '../fields/fields.service.js';
import { PHOTOS_BUCKET } from '../photos/photo-store.js';
import { rememberPlace } from '../places/remember-place.js';
import { eraseRatings } from '../ratings/ratings.service.js';
import { announceSearchable, listSearchable } from '../search/searchable.js';
import { canSee } from '../viewing/audiences.js';
import {
  ageOf,
  COLUMNS,
  contractGender,
  contractRelationship,
  type GeneralRow,
  isOldEnough,
  SELECT_GENERAL,
  toContract,
  valuesOf,
} from './fields.js';

type StoredProfile = GeneralRow & { userId: string; photo: string | null; unsafe: boolean };

const PLACEHOLDERS = COLUMNS.map((_, index) => `$${index + 2}`).join(', ');

/** What the general table gives a profile; the rest comes from the other tables. */
export type GeneralView = Omit<
  Profile,
  | 'status'
  | 'fans'
  | 'karma'
  | 'fields'
  | 'ownKeys'
  | 'feeds'
  | 'ownFeedsAudience'
  | 'page'
  | 'reduced'
>;

@Injectable()
export class ProfilesService {
  constructor(private readonly pool: Pool) {}

  async create(userId: string, general: GeneralRow): Promise<'created' | CreateProfileDenial> {
    if (!isOldEnough(general)) return CreateProfileDenial.CREATE_PROFILE_DENIAL_TOO_YOUNG;

    return inTransaction(this.pool, async (transaction) => {
      // Someone who left cannot come back through a request that was already on its way.
      await lockPeople(transaction, userId);
      const { rowCount } = await transaction.query(
        `INSERT INTO general (user_id, ${COLUMNS.join(', ')}, terms_accepted_at)
         SELECT $1, ${PLACEHOLDERS}, now()
         WHERE NOT EXISTS (SELECT FROM erased_users WHERE user_id = $1)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, ...valuesOf(general)],
      );
      if (!rowCount) return CreateProfileDenial.CREATE_PROFILE_DENIAL_ALREADY_EXISTS;
      await rememberPlace(transaction, general);
      await announceName(transaction, userId, general, true);
      await announceSearchable(transaction, userId);
      return 'created';
    });
  }

  async update(userId: string, general: GeneralRow): Promise<'updated' | UpdateGeneralDenial> {
    if (!isOldEnough(general)) return UpdateGeneralDenial.UPDATE_GENERAL_DENIAL_TOO_YOUNG;

    return inTransaction(this.pool, async (transaction) => {
      // The row stays locked until the end, so two changes at once announce the right name.
      const { rows } = await transaction.query<
        Pick<GeneralRow, 'firstName' | 'lastName' | 'country'>
      >(
        `SELECT first_name AS "firstName", last_name AS "lastName", country FROM general
         WHERE user_id = $1 FOR UPDATE`,
        [userId],
      );
      const before = rows[0];
      if (!before) return UpdateGeneralDenial.UPDATE_GENERAL_DENIAL_NO_PROFILE;

      const assignments = COLUMNS.map((column, index) => `${column} = $${index + 2}`).join(', ');
      await transaction.query(`UPDATE general SET ${assignments} WHERE user_id = $1`, [
        userId,
        ...valuesOf(general),
      ]);
      await rememberPlace(transaction, general);
      if (
        before.firstName !== general.firstName ||
        before.lastName !== general.lastName ||
        before.country !== general.country
      ) {
        await announceName(transaction, userId, general, false);
      }
      await announceSearchable(transaction, userId);
      return 'updated';
    });
  }

  /** The general tab as someone with this relation to the owner sees it. */
  async view(ownerId: string, relation: Relation): Promise<GeneralView | undefined> {
    const stored = await this.read(ownerId);
    if (!stored) return undefined;

    const shows = (audience: GeneralRow['placeAudience']) => canSee(relation, audience);
    const place = shows(stored.placeAudience);
    return {
      card: cardOf(stored),
      gender: contractGender(stored),
      relationship: shows(stored.relationshipAudience) ? contractRelationship(stored) : undefined,
      birthDay: shows(stored.birthdayAudience) ? stored.birthDay : undefined,
      birthMonth: shows(stored.birthdayAudience) ? stored.birthMonth : undefined,
      age: shows(stored.birthYearAudience) ? ageOf(stored) : undefined,
      city: place ? stored.city : undefined,
      state: place ? stored.state : undefined,
      country: place ? stored.country : undefined,
      own: relation === Relation.RELATION_SELF ? toContract(stored) : undefined,
    };
  }

  async cards(userIds: string[]): Promise<Card[]> {
    const { rows } = await this.pool.query<StoredProfile>(
      `SELECT user_id::text AS "userId", first_name AS "firstName", last_name AS "lastName", photo,
              unsafe
       FROM general WHERE user_id = ANY($1::bigint[]) AND NOT removed`,
      [userIds],
    );
    const byId = new Map(rows.map((row) => [row.userId, cardOf(row)]));
    return userIds.flatMap((userId) => byId.get(userId) ?? []);
  }

  /** Everything this person showed, photo included, and the name the others keep a copy of. */
  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await eraseRatings(transaction, userId);
      await eraseFields(transaction, userId);
      await eraseCrushes(transaction, userId);
      await eraseFeeds(transaction, userId);
      await transaction.query(
        `WITH erased AS (
         INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING
       ), status AS (
         DELETE FROM status WHERE user_id = $1
       ), gone AS (DELETE FROM general WHERE user_id = $1 RETURNING photo)
       INSERT INTO old_photos (photo) SELECT photo FROM gone WHERE photo IS NOT NULL
       ON CONFLICT DO NOTHING`,
        [userId],
      );
    });
  }

  /**
   * The staff removed the account: the profile shows to nobody from now on. Contas erases it
   * with everything else six months later.
   */
  async remove(userId: string): Promise<void> {
    await this.pool.query('UPDATE general SET removed = true WHERE user_id = $1', [userId]);
  }

  /** Marked unsafe by the staff, or no longer. The search learns it with the next version. */
  async mark(userId: string, unsafe: boolean): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        'UPDATE general SET unsafe = $2 WHERE user_id = $1 AND unsafe <> $2',
        [userId, unsafe],
      );
      if (rowCount) await announceSearchable(transaction, userId);
    });
  }

  /** A page of every profile as the search may know it, in order of id. */
  searchable(afterUserId: string | undefined, limit: number): Promise<ProfileSearchable[]> {
    return listSearchable(this.pool, afterUserId, limit);
  }

  private async read(userId: string): Promise<StoredProfile | undefined> {
    const { rows } = await this.pool.query<StoredProfile>(
      `SELECT user_id::text AS "userId", ${SELECT_GENERAL}, photo, unsafe FROM general
       WHERE user_id = $1 AND NOT removed`,
      [userId],
    );
    return rows[0];
  }
}

export function cardOf({
  userId,
  firstName,
  lastName,
  photo,
  unsafe,
}: Pick<StoredProfile, 'userId' | 'firstName' | 'lastName' | 'photo' | 'unsafe'>): Card {
  return {
    userId,
    firstName,
    lastName,
    unsafe,
    ...(photo ? photoPaths(PHOTOS_BUCKET, photo) : {}),
  };
}

/** Friends keeps the names in order, for its alphabetical lists, and the country, for its requests. */
async function announceName(
  transaction: PoolClient,
  userId: string,
  { firstName, lastName, country }: GeneralRow,
  created: boolean,
): Promise<void> {
  await announce(transaction, {
    topic: 'profiles',
    key: userId,
    payload: ProfileEvent.encode({
      event: { $case: 'named', value: { userId, firstName, lastName, country, created } },
    }).finish(),
  });
}
