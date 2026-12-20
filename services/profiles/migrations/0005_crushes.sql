-- Up Migration

-- "paqueras" and "gatos e gatas". Only their owner ever reads them.
CREATE TABLE crush_lists (
  owner_id bigint NOT NULL,
  list text NOT NULL CHECK (list IN ('crushes', 'hot')),
  person_id bigint NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, list, person_id),
  CHECK (owner_id <> person_id)
);
CREATE INDEX crush_lists_by_person ON crush_lists (person_id);

-- Pairs already told they match, lowest id first: taking someone off and back on tells nobody
-- again.
CREATE TABLE crush_matches (
  low_id bigint NOT NULL,
  high_id bigint NOT NULL,
  PRIMARY KEY (low_id, high_id),
  CHECK (low_id < high_id)
);

-- The last teaser from one person to another, for the limit of one a day. The text itself
-- goes only in the event.
CREATE TABLE teasers (
  from_id bigint NOT NULL,
  to_id bigint NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_id, to_id)
);
CREATE INDEX teasers_by_recipient ON teasers (to_id);
