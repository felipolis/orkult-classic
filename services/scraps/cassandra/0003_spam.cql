-- "denunciar spam" (Jan 2008) and the "spam" folder of the scrapbook menu: a reported scrap
-- leaves the page and waits here, newest first, for 30 days.
CREATE TABLE IF NOT EXISTS spam (
  owner_id bigint,
  scrap_id uuid,
  author_id bigint,
  text text,
  rich boolean,
  photo_id uuid,
  PRIMARY KEY (owner_id, scrap_id)
) WITH CLUSTERING ORDER BY (scrap_id DESC) AND default_time_to_live = 2592000;

-- The same scraps by who wrote them: to take them away too when that person leaves.
CREATE TABLE IF NOT EXISTS spam_by_author (
  author_id bigint,
  owner_id bigint,
  scrap_id uuid,
  PRIMARY KEY (author_id, owner_id, scrap_id)
) WITH default_time_to_live = 2592000;
