-- Visits to profiles. Perfil keeps them in Cassandra: every profile page view writes here.

-- One row per visitor a day, so a visitor counts once in the list. Gone after 30 days.
CREATE TABLE IF NOT EXISTS visits (
  owner_id bigint,
  day date,
  visitor_id bigint,
  visited_at timestamp,
  PRIMARY KEY ((owner_id, day), visitor_id)
) WITH default_time_to_live = 2592000;

-- Every visit of somebody else, since the profile was made.
CREATE TABLE IF NOT EXISTS view_counts (
  owner_id bigint PRIMARY KEY,
  views counter
);

-- What the home page shows, made again on the first look of each day from the days before:
-- the ten most recent visitors, each once, and the views counted until then.
CREATE TABLE IF NOT EXISTS recent_visitors (
  owner_id bigint PRIMARY KEY,
  built_on date,
  visitor_ids list<bigint>,
  views bigint
);
