import type { PoolClient } from 'pg';

/**
 * The city of a profile just saved, to be looked up unless it was before. A row already there is
 * held until the profile is saved too, so the cleaner does not take it for a place without anyone.
 */
export async function rememberPlace(
  transaction: PoolClient,
  { city, state, country }: { city: string; state: string; country: string },
): Promise<void> {
  if (!city) return;
  await transaction.query(
    `INSERT INTO places (city, state, country) VALUES (lower($1), lower($2), $3)
     ON CONFLICT (city, state, country) DO UPDATE SET city = excluded.city`,
    [city, state, country],
  );
}
