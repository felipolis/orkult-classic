import { Injectable } from '@nestjs/common';
import { UPCOMING_BIRTHDAY_DAYS, UPCOMING_BIRTHDAYS_SHOWN } from '@orkult/contracts/people-rules';
import type { Birthday } from '@orkult/contracts/profiles';
import { Pool } from 'pg';
import { FriendsClient } from '../clients/friends.client.js';

/** Days before each month in a leap year: 29 February has a place too. */
const DAYS_BEFORE = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
const YEAR_DAYS = 366;

function dayOfYear(month: number, day: number): number {
  return (DAYS_BEFORE[month - 1] ?? 0) + day;
}

/** "próximos aniversários" of the home: the friends' birthdays they show to friends. */
@Injectable()
export class BirthdaysService {
  constructor(
    private readonly pool: Pool,
    private readonly friends: FriendsClient,
  ) {}

  async upcoming(viewerId: string, month: number, day: number): Promise<Birthday[]> {
    const friendIds = await this.friends.allOf(viewerId);
    if (friendIds.length === 0) return [];
    const { rows } = await this.pool.query<{ userId: string; month: number; day: number }>(
      `SELECT user_id::text AS "userId", birth_month AS month, birth_day AS day FROM general
       WHERE user_id = ANY($1::bigint[]) AND birthday_audience <> 'only me' AND NOT removed`,
      [friendIds],
    );
    const today = dayOfYear(month, day);
    const ahead = (birthday: Birthday) =>
      (dayOfYear(birthday.month, birthday.day) - today + YEAR_DAYS) % YEAR_DAYS;
    return rows
      .filter((birthday) => ahead(birthday) < UPCOMING_BIRTHDAY_DAYS)
      .sort((a, b) => ahead(a) - ahead(b) || a.userId.localeCompare(b.userId))
      .slice(0, UPCOMING_BIRTHDAYS_SHOWN);
  }
}
