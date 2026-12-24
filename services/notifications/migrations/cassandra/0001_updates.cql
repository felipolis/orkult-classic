-- Each person's updates from friends, newest first. Every friend gets a copy when the update
-- happens ("fan-out on write"), so opening the home reads one slice of one partition. A copy
-- lasts 30 days. Whoever stopped being a friend, hid the update or removed what it is about is
-- left out when the box is read.
CREATE TABLE IF NOT EXISTS updates_by_user (
  user_id bigint,
  -- A version 7 uuid: it starts with the moment of the update, so the newest sort first.
  update_id uuid,
  actor_id bigint,
  -- What the update is about, such as "album:<id>": when that is removed, so is the update.
  content text,
  -- The update itself, as JSON.
  what text,
  PRIMARY KEY (user_id, update_id)
) WITH CLUSTERING ORDER BY (update_id DESC) AND default_time_to_live = 2592000;

-- Each person's own updates, as their friends got them: "minhas atualizações", to hide one.
CREATE TABLE IF NOT EXISTS updates_by_actor (
  actor_id bigint,
  update_id uuid,
  content text,
  what text,
  PRIMARY KEY (actor_id, update_id)
) WITH CLUSTERING ORDER BY (update_id DESC) AND default_time_to_live = 2592000;
