-- Up Migration

-- What each person chose about updates. No row: the choices of a new account.
CREATE TABLE settings (
  user_id bigint PRIMARY KEY,
  -- "ocultar atualizações": friends get none of this person's updates.
  hide_my_updates boolean NOT NULL DEFAULT false,
  -- "não mostrar atualizações dos meus amigos": the home has no box of updates.
  hide_friends_updates boolean NOT NULL DEFAULT false,
  -- Only the updates of friends in this group of the person's own.
  updates_group_id bigint
);

-- Each kind of e-mail one may turn off. No row: the default of that kind.
CREATE TABLE email_choices (
  user_id bigint NOT NULL,
  kind text NOT NULL,
  wanted boolean NOT NULL,
  PRIMARY KEY (user_id, kind)
);

-- When each person last got an e-mail of each kind: at most one an hour.
CREATE TABLE email_limits (
  user_id bigint NOT NULL,
  kind text NOT NULL,
  last_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, kind)
);
CREATE INDEX ON email_limits (last_at);

-- Addresses of people outside Orkult who asked for no more e-mails, kept only as a hash.
CREATE TABLE blocked_addresses (
  address_hash bytea PRIMARY KEY,
  blocked_at timestamptz NOT NULL DEFAULT now()
);

-- What was removed or hidden, such as "album:<id>" or "update:<id>": its updates are left out
-- of every box when read. Kept as long as the updates themselves.
CREATE TABLE withdrawn (
  content text PRIMARY KEY,
  withdrawn_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON withdrawn (withdrawn_at);

-- Photos added to one album within an hour are one update: "adicionou 8 fotos".
CREATE TABLE photo_batches (
  update_id uuid PRIMARY KEY,
  album_id uuid NOT NULL,
  started_at timestamptz NOT NULL
);
CREATE INDEX ON photo_batches (album_id, started_at);

CREATE TABLE batch_photos (
  update_id uuid NOT NULL REFERENCES photo_batches ON DELETE CASCADE,
  photo_id uuid NOT NULL,
  PRIMARY KEY (update_id, photo_id)
);
