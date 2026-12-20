-- Up Migration

-- Albums, as the page "Fotos" of dez/2008 lists them: the last updated first. Besides those a
-- person makes, one "scraps" album is made for them when they first add a photo to a scrap: its
-- title is the site's, in each reader's language, and everyone sees it, as everyone reads scraps.
CREATE TABLE albums (
  id uuid PRIMARY KEY,
  owner_id bigint NOT NULL,
  kind text NOT NULL DEFAULT 'own' CHECK (kind IN ('own', 'scraps')),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  audience text NOT NULL CHECK (audience IN ('everyone', 'friends', 'chosen')),
  -- The first photo that became ready, until the owner picks another.
  cover_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (CASE kind WHEN 'own' THEN title <> '' ELSE title = '' AND audience = 'everyone' END)
);
CREATE UNIQUE INDEX one_scraps_album ON albums (owner_id) WHERE kind = 'scraps';
CREATE INDEX albums_by_owner ON albums (owner_id, updated_at DESC);

-- "somente os amigos selecionados": each friend chosen, groups taken as they were then.
CREATE TABLE album_viewers (
  album_id uuid NOT NULL REFERENCES albums ON DELETE CASCADE,
  user_id bigint NOT NULL,
  PRIMARY KEY (album_id, user_id)
);
CREATE INDEX album_viewers_by_user ON album_viewers (user_id);

-- A photo is "waiting" for its file, "received" while the worker reads it, then "ready". Only
-- ready photos are seen by anyone but their owner. The newest come first: a new photo takes a
-- position before all the others.
CREATE TABLE photos (
  id uuid PRIMARY KEY,
  album_id uuid NOT NULL REFERENCES albums ON DELETE CASCADE,
  owner_id bigint NOT NULL,
  position integer NOT NULL,
  caption text NOT NULL DEFAULT '',
  -- "rejected": the file was no photo. The row stays a day, so it counts in the hourly limit
  -- and what may still be sent to its address is cleaned up with it.
  state text NOT NULL CHECK (state IN ('waiting', 'received', 'ready', 'rejected')),
  -- A photo for a scrap shows only once a scrap names it; unclaimed, it goes after a day.
  claimed boolean NOT NULL DEFAULT true,
  width integer,
  height integer,
  added_at timestamptz NOT NULL DEFAULT now(),
  CHECK (state <> 'ready' OR (width > 0 AND height > 0))
);
CREATE INDEX photos_in_album ON photos (album_id, position);
CREATE INDEX photos_by_owner ON photos (owner_id, added_at DESC);
-- Photos that never became ready, or that no scrap claimed, are taken away after a while.
CREATE INDEX photos_waiting ON photos (added_at) WHERE state <> 'ready' OR NOT claimed;

ALTER TABLE albums ADD FOREIGN KEY (cover_id) REFERENCES photos ON DELETE SET NULL;

-- Who is on a photo, where: each side from 0 to 1 of the photo.
CREATE TABLE tags (
  photo_id uuid NOT NULL REFERENCES photos ON DELETE CASCADE,
  person_id bigint NOT NULL,
  tagger_id bigint NOT NULL,
  x real NOT NULL CHECK (x BETWEEN 0 AND 1),
  y real NOT NULL CHECK (y BETWEEN 0 AND 1),
  width real NOT NULL CHECK (width > 0 AND x + width <= 1.0001),
  height real NOT NULL CHECK (height > 0 AND y + height <= 1.0001),
  tagged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (photo_id, person_id)
);
CREATE INDEX tags_by_person ON tags (person_id, tagged_at DESC);
CREATE INDEX tags_by_tagger ON tags (tagger_id);

-- An album shared by e-mail. Only a hash of each secret is kept: the e-mail has the secret.
CREATE TABLE shares (
  id uuid PRIMARY KEY,
  album_id uuid NOT NULL REFERENCES albums ON DELETE CASCADE,
  address text NOT NULL,
  key_hash bytea NOT NULL UNIQUE,
  shared_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX shares_by_album ON shares (album_id, shared_at DESC);

-- How many addresses each person shared with on each day.
CREATE TABLE share_tries (
  owner_id bigint NOT NULL,
  day date NOT NULL,
  addresses integer NOT NULL,
  PRIMARY KEY (owner_id, day)
);

-- Favorite videos: an address of YouTube each, newest first.
CREATE TABLE videos (
  id uuid PRIMARY KEY,
  owner_id bigint NOT NULL,
  youtube_id text NOT NULL CHECK (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  added_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, youtube_id)
);
CREATE INDEX videos_by_owner ON videos (owner_id, added_at DESC);

-- Who sees the videos: absent, friends.
CREATE TABLE video_settings (
  user_id bigint PRIMARY KEY,
  audience text NOT NULL CHECK (audience IN ('friends', 'friends of friends', 'everyone'))
);

-- What is left to take away outside this database, written in the same transaction that took
-- the rows away: files in the bucket, and the comments of a photo in Cassandra.
CREATE TABLE cleanups (
  -- "original": only the file sent, once its sizes are made.
  kind text NOT NULL CHECK (kind IN ('file', 'original', 'comments')),
  target text NOT NULL,
  since timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, target)
);

-- People who left Orkult, so nothing about them is written again.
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
