-- Up Migration

ALTER TABLE users
  -- Sees the moderation panel. Only given by the "grant-staff" command, never by a call.
  ADD COLUMN staff boolean NOT NULL DEFAULT false,
  -- Cannot log in before this. A time already past means nothing.
  ADD COLUMN suspended_until timestamptz,
  -- Removed by the staff: shows to nobody, and is erased for good six months later.
  ADD COLUMN removed_at timestamptz,
  -- Hides what the staff marked unsafe. On for everyone, as Orkut did in Brazil in Dec 2008.
  ADD COLUMN safety_filter boolean NOT NULL DEFAULT true;

-- Someone who left or was removed, until every service has said it erased them.
CREATE TABLE departures (
  user_id bigint PRIMARY KEY,
  -- When the others are told to erase: at once for who left, six months on for who was removed.
  erase_at timestamptz NOT NULL,
  told boolean NOT NULL,
  -- The staff were warned that a service is late, once.
  overdue boolean NOT NULL DEFAULT false
);
CREATE INDEX departures_to_tell ON departures (erase_at) WHERE NOT told;

-- "Erased in X", one row per service, until all have answered and the departure is done.
CREATE TABLE erasures (
  user_id bigint NOT NULL REFERENCES departures ON DELETE CASCADE,
  service text NOT NULL,
  PRIMARY KEY (user_id, service)
);
