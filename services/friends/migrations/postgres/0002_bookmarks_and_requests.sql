-- Up Migration

-- "What's a bookmark?" (Help, March 2008): people someone wants to remember. Only they see it.
CREATE TABLE bookmarks (
  user_id bigint NOT NULL,
  bookmarked_id bigint NOT NULL,
  since timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, bookmarked_id),
  CHECK (user_id <> bookmarked_id)
);
CREATE INDEX ON bookmarks (bookmarked_id);

-- "Who may send me friend requests" (Help, October 2008). The country of each person is a copy
-- from Perfil, which only this rule reads; without a list of countries, anyone may ask.
ALTER TABLE people
  ADD COLUMN country text,
  ADD COLUMN asked_from text[] CHECK (cardinality(asked_from) > 0);
