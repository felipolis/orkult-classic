-- Up Migration

-- Every app ever sent, as its XML card said it the last time it was read. The app itself lives
-- on its developer's site: here is only its card.
CREATE TABLE apps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  developer_id bigint NOT NULL,
  card_url text NOT NULL UNIQUE,
  title text NOT NULL,
  author text NOT NULL,
  description text NOT NULL,
  thumbnail_url text NOT NULL,
  screenshot_url text NOT NULL,
  -- The views, on the developer's site; the profile one may be missing.
  canvas_url text NOT NULL,
  profile_url text NOT NULL,
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'approved', 'refused', 'taken_down')),
  refusal text NOT NULL DEFAULT '',
  -- An approved app whose card changed: the new card waits for the staff, while the directory
  -- keeps showing the one they approved.
  draft jsonb,
  sent_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  -- Counted again every hour, so a page of "mais popular" keeps its order for an hour and
  -- adding an app never waits on one hot row.
  users integer NOT NULL DEFAULT 0,
  rating_sum integer NOT NULL DEFAULT 0,
  ratings integer NOT NULL DEFAULT 0
);
CREATE INDEX apps_popular ON apps (users DESC, id) WHERE state = 'approved';
CREATE INDEX apps_newest ON apps (approved_at DESC, id) WHERE state = 'approved';
CREATE INDEX apps_waiting ON apps (sent_at, id) WHERE state = 'pending' OR draft IS NOT NULL;
CREATE INDEX ON apps (developer_id);

-- Who added which app: the left column and the profile, in the person's order.
CREATE TABLE additions (
  user_id bigint NOT NULL,
  app_id uuid NOT NULL REFERENCES apps ON DELETE CASCADE,
  position integer NOT NULL,
  -- "Adicionar ao meu perfil" and "Postar atualizações para os meus amigos".
  on_profile boolean NOT NULL,
  posts_updates boolean NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, app_id)
);
CREATE INDEX ON additions (app_id, user_id);

-- One rating a person an app, with a comment or not.
CREATE TABLE reviews (
  app_id uuid NOT NULL REFERENCES apps ON DELETE CASCADE,
  user_id bigint NOT NULL,
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text NOT NULL,
  rated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (app_id, user_id)
);
CREATE INDEX ON reviews (app_id, rated_at DESC) WHERE comment <> '';
CREATE INDEX ON reviews (user_id);

-- The updates each person's apps posted: three an app a day. Rows older than a day go.
CREATE TABLE activities (
  user_id bigint NOT NULL,
  app_id uuid NOT NULL,
  posted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON activities (user_id, app_id, posted_at);

-- The messages each person sent through apps, one row a recipient: ten a day in all. The key
-- of the sending keeps a second try from counting twice.
CREATE TABLE app_messages (
  user_id bigint NOT NULL,
  send_key uuid NOT NULL,
  recipient_id bigint NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, send_key, recipient_id)
);
CREATE INDEX ON app_messages (user_id, sent_at);

-- People who left Orkult, so nothing about them is written again.
CREATE TABLE erased_users (
  user_id bigint PRIMARY KEY,
  erased_at timestamptz NOT NULL DEFAULT now()
);

-- What Debezium takes to Kafka: see the service kit.
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  topic text NOT NULL,
  key text NOT NULL,
  payload bytea NOT NULL
);
CREATE PUBLICATION outbox FOR TABLE outbox;
