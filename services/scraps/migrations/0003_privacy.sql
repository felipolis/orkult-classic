-- Up Migration

-- The privacy tab of the settings, as Reach: friends 1, friends of friends 2, everyone 3. Nobody
-- has a row until they choose; until then, everyone, as before December 2007.
CREATE TABLE privacy (
  user_id bigint PRIMARY KEY,
  writers smallint NOT NULL CHECK (writers BETWEEN 1 AND 3),
  readers smallint NOT NULL CHECK (readers BETWEEN 1 AND 3),
  testimonial_readers smallint NOT NULL CHECK (testimonial_readers BETWEEN 1 AND 3)
);
