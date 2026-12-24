import { Injectable } from '@nestjs/common';
import type { FriendPlace } from '@orkult/contracts/profiles';
import { Pool } from 'pg';
import { FriendsClient } from '../clients/friends.client.js';
import { cardOf } from '../general/profiles.service.js';

type Row = Parameters<typeof cardOf>[0] & { latitude: number | null; longitude: number | null };

/** "friends map": every friend of the viewer, and where they live when they show it to friends. */
@Injectable()
export class FriendsMapService {
  constructor(
    private readonly pool: Pool,
    private readonly friends: FriendsClient,
  ) {}

  async of(viewerId: string): Promise<FriendPlace[]> {
    const friendIds = await this.friends.allOf(viewerId);
    if (friendIds.length === 0) return [];
    const { rows } = await this.pool.query<Row>(
      `SELECT g.user_id::text AS "userId", g.first_name AS "firstName", g.last_name AS "lastName",
         g.photo, g.unsafe, p.latitude, p.longitude
       FROM general g
       LEFT JOIN places p ON p.city = lower(g.city) AND p.state = lower(g.state)
         AND p.country = g.country AND g.place_audience <> 'only me'
       WHERE g.user_id = ANY($1::bigint[]) AND NOT g.removed
       ORDER BY g.first_name, g.last_name, g.user_id`,
      [friendIds],
    );
    return rows.map(({ latitude, longitude, ...person }) => ({
      card: cardOf(person),
      point: latitude !== null && longitude !== null ? { latitude, longitude } : undefined,
    }));
  }
}
