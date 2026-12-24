-- Up Migration

-- Everyone with a profile. The name is a copy from Perfil, only to put lists in alphabetical
-- order. The row is also what two requests at once wait for, so counts stay right.
CREATE TABLE people (
  user_id bigint PRIMARY KEY,
  sort_name text COLLATE "und-x-icu",
  -- The groups every account starts with were made, so a repeated event does not make them again.
  starter_groups_made boolean NOT NULL DEFAULT false
);

-- Each friendship is two rows, one for each side, so "friends of X" is one index read for anyone.
CREATE TABLE friendships (
  user_id bigint NOT NULL,
  friend_id bigint NOT NULL,
  since timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, friend_id),
  CHECK (user_id <> friend_id)
);
CREATE INDEX ON friendships (user_id, since DESC);

CREATE TABLE requests (
  from_id bigint NOT NULL,
  to_id bigint NOT NULL,
  message text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (from_id, to_id),
  CHECK (from_id <> to_id)
);
CREATE INDEX ON requests (to_id, sent_at DESC);
CREATE INDEX ON requests (expires_at);

-- Every account starts with five groups. Those have no name: each language names them, until the
-- owner gives one of them a name of their own.
CREATE TABLE groups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL,
  name text,
  starter text CHECK (starter IN ('best_friends', 'family', 'friends', 'school', 'work')),
  UNIQUE (id, owner_id),
  CHECK ((name IS NULL) <> (starter IS NULL))
);
CREATE UNIQUE INDEX ON groups (owner_id, lower(name));
CREATE UNIQUE INDEX ON groups (owner_id, starter);

-- Only friends go in a group, and they leave it with the friendship.
CREATE TABLE group_members (
  group_id bigint NOT NULL,
  owner_id bigint NOT NULL,
  friend_id bigint NOT NULL,
  PRIMARY KEY (group_id, friend_id),
  FOREIGN KEY (group_id, owner_id) REFERENCES groups (id, owner_id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id, friend_id) REFERENCES friendships (user_id, friend_id) ON DELETE CASCADE
);
CREATE INDEX ON group_members (owner_id, friend_id);

CREATE TABLE ignores (
  user_id bigint NOT NULL,
  ignored_id bigint NOT NULL,
  since timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ignored_id),
  CHECK (user_id <> ignored_id)
);
CREATE INDEX ON ignores (ignored_id);

-- How many invitations someone sent on each day, to stop spam.
CREATE TABLE invitations (
  user_id bigint NOT NULL,
  day date NOT NULL,
  sent integer NOT NULL,
  PRIMARY KEY (user_id, day)
);

-- Addresses invited lately, by anyone, so nobody gets more than one invitation a week. Only a
-- hash of the address is kept: the address itself is nobody's business here.
CREATE TABLE invited_addresses (
  email_hash bytea PRIMARY KEY,
  invited_at timestamptz NOT NULL
);

-- People who left Orkult. A name announced before that may still arrive after it, because the
-- two come from different topics.
CREATE TABLE erased_users (
  user_id bigint PRIMARY KEY,
  erased_at timestamptz NOT NULL DEFAULT now()
);

-- Events on their way to Kafka. Debezium reads them in the write-ahead log, so rows are
-- deleted in the same transaction that writes them and the table is always empty.
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  topic text NOT NULL,
  key text NOT NULL,
  payload bytea NOT NULL
);
CREATE PUBLICATION outbox FOR TABLE outbox;
