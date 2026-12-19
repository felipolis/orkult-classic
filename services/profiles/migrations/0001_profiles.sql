-- Up Migration

-- The general tab: one column per field, and beside each field that has one, the key that says
-- who may see it. Created once per account, after the first login.
CREATE TABLE general (
  user_id bigint PRIMARY KEY,
  first_name text NOT NULL,
  last_name text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('female', 'male')),
  relationship text NOT NULL CHECK (relationship IN (
    'no answer', 'single', 'married', 'committed', 'open marriage', 'open relationship'
  )),
  relationship_audience text NOT NULL,
  birth_day smallint NOT NULL,
  birth_month smallint NOT NULL,
  birthday_audience text NOT NULL,
  birth_year smallint NOT NULL,
  birth_year_audience text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  country text NOT NULL,
  place_audience text NOT NULL,
  -- Its two sizes are "<photo>.jpg" and "<photo>-small.jpg" in the bucket "photos".
  photo uuid,
  terms_accepted_at timestamptz NOT NULL,
  CHECK (
    relationship_audience IN ('only me', 'friends', 'friends of friends', 'everyone') AND
    birthday_audience IN ('only me', 'friends', 'friends of friends', 'everyone') AND
    birth_year_audience IN ('only me', 'friends', 'friends of friends', 'everyone') AND
    place_audience IN ('only me', 'friends', 'friends of friends', 'everyone')
  )
);

-- Photos no profile points to, waiting to be erased from the bucket. They are noted in the same
-- transaction that lets go of them, so none is forgotten if the bucket is away. A new photo is
-- noted before it is stored, with time to be stored first: if the profile never points to it,
-- it goes too.
CREATE TABLE old_photos (
  photo uuid PRIMARY KEY,
  erase_after timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON old_photos (erase_after);

-- People who left Orkult, so a profile being made at that moment is not made after the erasing.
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
