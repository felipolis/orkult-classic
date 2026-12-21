-- Up Migration

-- People who left Orkult, so a report that comes late brings nothing of theirs back.
CREATE TABLE erased_users (
  user_id bigint PRIMARY KEY,
  erased_at timestamptz NOT NULL DEFAULT now()
);

-- When the author left Orkult on their own: the cases about them stay six months from then, as
-- they would after a removal by the staff, so leaving does not escape a case.
ALTER TABLE cases ADD COLUMN author_left_at timestamptz;
