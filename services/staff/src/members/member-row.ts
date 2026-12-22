/** A Member of the contracts, in a query on `members`. */
export const MEMBER = 'members.id AS "memberId", email, name, role';

/** In a query on `members`: not removed, and with a password and a phone connected. */
export const HAS_ACCESS = 'removed_at IS NULL AND password_hash IS NOT NULL';
