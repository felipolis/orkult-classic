-- Up Migration

-- The e-mails to be sent, and for some days the ones already sent. The key is the id of the
-- event that asked for it: if the same event arrives again, its e-mail is already here.
CREATE TABLE emails (
  event_id uuid PRIMARY KEY,
  kind text NOT NULL,
  language text NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'sent', 'given up')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  finished_at timestamptz,

  -- Who it is for and the secret of its link. Both are erased as soon as it is finished.
  recipient text,
  user_id bigint,
  token text,
  CHECK (status = 'waiting' OR (recipient IS NULL AND user_id IS NULL AND token IS NULL))
);
CREATE INDEX ON emails (next_attempt_at) WHERE status = 'waiting';
CREATE INDEX ON emails (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX ON emails (finished_at);

-- People who left Orkult. An e-mail asked for before that may still arrive after it, because
-- the two come from different topics.
CREATE TABLE erased_users (
  user_id bigint PRIMARY KEY,
  erased_at timestamptz NOT NULL DEFAULT now()
);
