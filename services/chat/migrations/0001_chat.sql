-- Up Migration

-- What each person chose under their name, and who sees whether they are on line.
CREATE TABLE settings (
  user_id bigint PRIMARY KEY,
  choice text NOT NULL DEFAULT 'available' CHECK (choice IN ('available', 'busy', 'offline')),
  audience text NOT NULL DEFAULT 'chat_list' CHECK (audience IN ('chat_list', 'all_friends'))
);

-- The chat list of each person, as last ranked: who it shows, best first.
CREATE TABLE lists (
  owner_id bigint NOT NULL,
  friend_id bigint NOT NULL,
  rank integer NOT NULL,
  PRIMARY KEY (owner_id, friend_id)
);
-- "Is this person on their list?", asked for everyone on line.
CREATE INDEX ON lists (friend_id);

-- When each list was ranked: once a day, the first time it is needed.
CREATE TABLE lists_ranked (
  owner_id bigint PRIMARY KEY,
  ranked_at timestamptz NOT NULL
);

-- Friends the person put on the list or took off it by hand: each ranking keeps the choice.
CREATE TABLE list_choices (
  owner_id bigint NOT NULL,
  friend_id bigint NOT NULL,
  on_list boolean NOT NULL,
  PRIMARY KEY (owner_id, friend_id)
);

-- The scraps of the last 30 days, from the topic of Recados: whom each person writes to. Keyed
-- by the scrap, so an event read twice counts once.
CREATE TABLE recent_scraps (
  scrap_id text PRIMARY KEY,
  author_id bigint NOT NULL,
  owner_id bigint NOT NULL,
  sent_at timestamptz NOT NULL
);
CREATE INDEX ON recent_scraps (author_id, sent_at);
CREATE INDEX ON recent_scraps (sent_at);

-- People who left Orkult. A scrap read after that must not bring them back.
CREATE TABLE erased_users (
  user_id bigint PRIMARY KEY
);
