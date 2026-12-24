-- Up Migration

-- Testimonials. Scraps live in Cassandra; these are few, change state and need one per pair,
-- so Recados keeps them in Postgres.
CREATE TABLE testimonials (
  id uuid PRIMARY KEY,
  author_id bigint NOT NULL,
  owner_id bigint NOT NULL,
  text text NOT NULL CHECK (text <> ''),
  written_at timestamptz NOT NULL DEFAULT now(),
  -- Empty while it waits for the owner's answer.
  accepted_at timestamptz,
  CHECK (author_id <> owner_id)
);
-- One waits at a time for each pair, and one shows: a newer one takes the older one's place.
CREATE UNIQUE INDEX one_waiting ON testimonials (author_id, owner_id) WHERE accepted_at IS NULL;
CREATE UNIQUE INDEX one_accepted ON testimonials (author_id, owner_id) WHERE accepted_at IS NOT NULL;
CREATE INDEX by_owner ON testimonials (owner_id);
CREATE INDEX by_author ON testimonials (author_id);

-- People who left Orkult, so a testimonial being written at that moment is not kept.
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
