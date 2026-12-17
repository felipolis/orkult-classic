-- Up Migration

-- Only people who proved their e-mail. Always in lower case, so one address is one account.
CREATE TABLE users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  language text NOT NULL
);

-- Someone who signed up and has not opened the link in the e-mail yet. Each request keeps its
-- own password, asked again by the link: one a stranger made with your address is no use to you.
CREATE TABLE sign_ups (
  token_hash bytea PRIMARY KEY,
  email text NOT NULL,
  password_hash text NOT NULL,
  language text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON sign_ups (email);
CREATE INDEX ON sign_ups (expires_at);

CREATE TABLE password_resets (
  token_hash bytea PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON password_resets (user_id);
CREATE INDEX ON password_resets (expires_at);

CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON sessions (user_id);
CREATE INDEX ON sessions (expires_at);

-- Events on their way to Kafka. Debezium reads them in the write-ahead log, so rows are
-- deleted in the same transaction that writes them and the table is always empty.
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  topic text NOT NULL,
  key text NOT NULL,
  payload bytea NOT NULL
);
CREATE PUBLICATION outbox FOR TABLE outbox;
