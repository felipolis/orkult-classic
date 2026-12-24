-- Up Migration

-- What is told once and never again, however late it happens again: a new fan, a tag on a photo,
-- an invitation to a community. It goes when either of the two leaves Orkult.
CREATE TABLE told_once (
  cause_id uuid PRIMARY KEY,
  user_id bigint NOT NULL,
  sender_id bigint NOT NULL
);
CREATE INDEX ON told_once (user_id);
CREATE INDEX ON told_once (sender_id);
