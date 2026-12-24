-- The latest comments others wrote on each person's photos, for the home page (Help 93142, June
-- 2008). Only where each one is: the text is read from comments_by_photo, so a comment taken away
-- there is gone from here too, and its row goes by itself after 30 days.
CREATE TABLE IF NOT EXISTS latest_comments (
  owner_id bigint,
  comment_id uuid,
  photo_id uuid,
  PRIMARY KEY (owner_id, comment_id)
) WITH CLUSTERING ORDER BY (comment_id DESC) AND default_time_to_live = 2592000;
