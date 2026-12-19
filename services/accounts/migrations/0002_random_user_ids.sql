-- Up Migration

-- An id that counts 1, 2, 3 lets anyone visit every profile in turn. Like the uids of Orkut, a new
-- one is a random number of 19 digits: 60 random bits on top of 2^60, so all have the same length.
-- The random bits come from a version 4 uuid, leaving out the hex digit that is always "4".
CREATE FUNCTION new_user_id() RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
  digits text;
  candidate bigint;
BEGIN
  LOOP
    digits := replace(gen_random_uuid()::text, '-', '');
    candidate := 1152921504606846976 +
      ('x' || substr(digits, 1, 12) || substr(digits, 14, 3))::bit(60)::bigint;
    -- Two of the same in 2^60 will not happen, but if it does, the next try is free.
    EXIT WHEN NOT EXISTS (SELECT FROM users WHERE id = candidate);
  END LOOP;
  RETURN candidate;
END
$$;

ALTER TABLE users ALTER COLUMN id DROP IDENTITY;
ALTER TABLE users ALTER COLUMN id SET DEFAULT new_user_id();
