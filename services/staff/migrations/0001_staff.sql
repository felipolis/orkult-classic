-- Up Migration

-- Who works on Orkult. Someone removed stays here, without access, while the record names them.
CREATE TABLE members (
  -- Never mistaken for the id of an account of Orkult, which is a number.
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(email)),
  name text NOT NULL DEFAULT '',
  -- A Role of the contracts: 1 moderator, 2 administrator, 3 owner.
  role smallint NOT NULL CHECK (role BETWEEN 1 AND 3),
  -- Both empty until the person takes the access, and again after they lose it.
  password_hash text,
  -- The key of the phone's codes, sealed with a key that is not in the database.
  code_key bytea,
  -- The last code used, by its place in time: a code opens the panel once.
  last_code_step bigint NOT NULL DEFAULT 0,
  last_log_in_at timestamptz,
  removed_at timestamptz,
  CHECK ((password_hash IS NULL) = (code_key IS NULL)),
  CHECK (removed_at IS NULL OR password_hash IS NULL)
);
CREATE UNIQUE INDEX members_email ON members (email) WHERE removed_at IS NULL;
CREATE UNIQUE INDEX members_one_owner ON members (role) WHERE role = 3 AND removed_at IS NULL;

-- The link of an invitation or of a new access: one per person, the last one sent.
CREATE TABLE access_links (
  member_id uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  -- What the phone is connected with, sealed too. It becomes the person's when they finish.
  code_key bytea NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON sessions (member_id);

-- Who came in, was invited and was removed. Written once and never changed; kept five years.
CREATE TABLE record (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- A RecordStep of the contracts.
  step smallint NOT NULL,
  -- Null when a command on the server did it.
  staff_id uuid REFERENCES members,
  about_id uuid REFERENCES members,
  client_address text NOT NULL,
  done_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON record (staff_id);
CREATE INDEX ON record (about_id);

-- Not even the service's own user can change the record, or erase it before its time.
CREATE FUNCTION record_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.done_at < now() - interval '5 years' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'The record is written once and kept five years';
END
$$;
CREATE TRIGGER record_kept BEFORE UPDATE OR DELETE ON record
  FOR EACH ROW EXECUTE FUNCTION record_is_kept();
CREATE TRIGGER record_not_emptied BEFORE TRUNCATE ON record
  FOR EACH STATEMENT EXECUTE FUNCTION record_is_kept();

-- Events on their way to Kafka. Debezium reads them in the write-ahead log, so rows are
-- deleted in the same transaction that writes them and the table is always empty.
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  topic text NOT NULL,
  key text NOT NULL,
  payload bytea NOT NULL
);
CREATE PUBLICATION outbox FOR TABLE outbox;
