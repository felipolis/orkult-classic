-- Up Migration

-- One case per content reported, whatever the number of reports. The copy of the content is
-- the one of the first report, or of the one that opened the case again: what was reported,
-- even if it changes or goes later.
CREATE TABLE cases (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- A ContentKind of the contracts.
  kind smallint NOT NULL,
  content_id text NOT NULL,
  -- Whom a suspension or removal falls on; null when nobody, or after they left.
  author_id bigint,
  place_id text NOT NULL,
  -- Child abuse or other illegal content: before everything, and kept for the law.
  illegal boolean NOT NULL DEFAULT false,
  -- Different people who reported it since it was last opened.
  reporters integer NOT NULL DEFAULT 0,
  -- Someone said it is pretending to be them: 15 working days to answer.
  due_at timestamptz,
  taken_by bigint,
  opened_at timestamptz NOT NULL DEFAULT now(),
  -- An Action of the contracts, once decided. A new reporter opens the case again.
  decision smallint,
  decided_at timestamptz,
  held boolean NOT NULL DEFAULT false,
  evidence_title text NOT NULL,
  evidence_text text NOT NULL,
  evidence_image bytea,
  -- [{ authorId, text, saidAt }] of a reported chat.
  evidence_lines jsonb NOT NULL DEFAULT '[]',
  UNIQUE (kind, content_id),
  CHECK ((decision IS NULL) = (decided_at IS NULL))
);
-- The open queue: illegal first, then the most reported, then the oldest.
CREATE INDEX cases_open ON cases (illegal DESC, reporters DESC, opened_at, id) WHERE decision IS NULL;
CREATE INDEX cases_closed ON cases (decided_at DESC, id DESC) WHERE decision IS NOT NULL;
CREATE INDEX ON cases (taken_by) WHERE decision IS NULL;
CREATE INDEX ON cases (author_id);

CREATE TABLE reports (
  case_id bigint NOT NULL REFERENCES cases ON DELETE CASCADE,
  -- The event that brought it, so one read twice counts once.
  event_id uuid PRIMARY KEY,
  -- Null when a service found it on its own, or after the reporter left.
  reporter_id bigint,
  -- A Reason of the contracts.
  reason smallint NOT NULL,
  details text NOT NULL,
  genuine_profile_id bigint,
  reported_at timestamptz NOT NULL
);
CREATE INDEX ON reports (case_id, reported_at);
CREATE INDEX ON reports (reporter_id);
-- The same person reporting the same content again adds nothing.
CREATE UNIQUE INDEX reports_once ON reports (case_id, reporter_id);

-- Everything the staff did and looked at. Written once and never changed; kept five years.
CREATE TABLE audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  staff_id bigint NOT NULL,
  what text NOT NULL,
  case_id bigint,
  note text NOT NULL DEFAULT '',
  done_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON audit (case_id, id);

-- Not even the service's own user can change the record, or erase it before its time. The
-- grants alone would not do: the owner of a table can give them back to itself.
CREATE FUNCTION audit_is_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.done_at < now() - interval '5 years' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'The audit record is written once and kept five years';
END
$$;
CREATE TRIGGER audit_kept BEFORE UPDATE OR DELETE ON audit
  FOR EACH ROW EXECUTE FUNCTION audit_is_kept();
CREATE TRIGGER audit_not_emptied BEFORE TRUNCATE ON audit
  FOR EACH STATEMENT EXECUTE FUNCTION audit_is_kept();
REVOKE UPDATE, TRUNCATE ON audit FROM CURRENT_USER;

-- Events on their way to Kafka. Debezium reads them in the write-ahead log, so rows are
-- deleted in the same transaction that writes them and the table is always empty.
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  topic text NOT NULL,
  key text NOT NULL,
  payload bytea NOT NULL
);
CREATE PUBLICATION outbox FOR TABLE outbox;
