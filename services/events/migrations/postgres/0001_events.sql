-- Up Migration

-- An event, as orkut launched them in Oct–Nov 2008. Its day and time are where it happens, in
-- the time zone of the page that wrote it: "past" is the end of that day, there.
CREATE TABLE events (
  id uuid PRIMARY KEY,
  owner_id bigint NOT NULL,
  title text NOT NULL CHECK (title <> ''),
  privacy text NOT NULL CHECK (privacy IN ('open', 'public', 'private')),
  starts_on date NOT NULL,
  -- Absent when the owner left the time out.
  starts_at time,
  time_zone text NOT NULL,
  address text NOT NULL DEFAULT '',
  details text NOT NULL DEFAULT '',
  -- "pending" until the worker looks the address up; "none" without an address, or with the
  -- map turned off.
  geo text NOT NULL CHECK (geo IN ('pending', 'found', 'not_found', 'none')),
  latitude double precision,
  longitude double precision,
  -- While pending: when the worker may look it up next, and how many lookups failed. Each
  -- failure waits twice as long as the one before.
  place_after timestamptz NOT NULL DEFAULT now(),
  place_tries integer NOT NULL DEFAULT 0,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- The last change its guests are told of: date, time, place or details.
  changed_at timestamptz,
  -- The last time the owner opened it: newer answers show in their box.
  owner_seen_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((geo = 'found') = (latitude IS NOT NULL AND longitude IS NOT NULL))
);
CREATE INDEX events_by_owner ON events (owner_id, starts_on);
CREATE INDEX events_by_day ON events (owner_id, created_at);
CREATE INDEX events_to_place ON events (place_after) WHERE geo = 'pending';

-- Everyone invited, or who came in by themselves to an open event. The owner is not here:
-- they always go.
CREATE TABLE guests (
  event_id uuid NOT NULL REFERENCES events ON DELETE CASCADE,
  user_id bigint NOT NULL,
  answer text NOT NULL CHECK (answer IN ('none', 'yes', 'maybe', 'no')),
  invited_by bigint NOT NULL,
  invited_at timestamptz NOT NULL DEFAULT now(),
  answered_at timestamptz,
  -- The last time this guest opened the event: changes and cancellations after it show in
  -- their box.
  seen_at timestamptz,
  PRIMARY KEY (event_id, user_id)
);
CREATE INDEX guests_by_user ON guests (user_id, event_id);

-- Who left Orkult: an event of theirs that was still being made when they left is cancelled
-- as it comes, and they are invited nowhere.
CREATE TABLE erased_users (
  user_id bigint PRIMARY KEY
);

-- What Debezium takes to Kafka: see the service kit.
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  topic text NOT NULL,
  key text NOT NULL,
  payload bytea NOT NULL
);
CREATE PUBLICATION outbox FOR TABLE outbox;
