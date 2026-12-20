-- Up Migration

-- Up to five feeds a person, read when added and about once a day after.
CREATE TABLE feeds (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL,
  url text NOT NULL,
  title text NOT NULL,
  -- The site the feed names, for "ver site"; empty when it names none.
  site text NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  -- When the reader takes it next. Taking it moves this ahead, so two readers never share one.
  next_read_at timestamptz NOT NULL,
  failures integer NOT NULL DEFAULT 0,
  UNIQUE (user_id, url)
);
CREATE INDEX feeds_by_next_read ON feeds (next_read_at);

-- Items as they were read: one that left the site stays, as in 2008.
CREATE TABLE feed_items (
  feed_id bigint NOT NULL REFERENCES feeds ON DELETE CASCADE,
  -- The guid or id the feed gives, else the link, else the title.
  key text NOT NULL,
  title text NOT NULL,
  link text NOT NULL,
  published_at timestamptz,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (feed_id, key)
);

-- Who sees the feeds; without a row, friends.
CREATE TABLE feed_settings (
  user_id bigint PRIMARY KEY,
  audience text NOT NULL CHECK (audience IN ('friends', 'friends of friends', 'everyone'))
);

-- Tries to add a feed, per day: each one makes Perfil fetch an address someone typed.
CREATE TABLE feed_tries (
  user_id bigint NOT NULL,
  day date NOT NULL,
  tries integer NOT NULL,
  PRIMARY KEY (user_id, day)
);
