-- Photo comments. Mídia keeps them in Cassandra: many per photo, read newest first in one slice of
-- one partition, and never changed after they are written. The ids are version 7 uuids, which
-- begin with the moment, so they sort by time.

CREATE TABLE IF NOT EXISTS comments_by_photo (
  photo_id uuid,
  comment_id uuid,
  author_id bigint,
  text text,
  PRIMARY KEY (photo_id, comment_id)
) WITH CLUSTERING ORDER BY (comment_id DESC);

-- What each person wrote, on any photo: to take it all away when they leave.
CREATE TABLE IF NOT EXISTS comments_by_author (
  author_id bigint,
  photo_id uuid,
  comment_id uuid,
  PRIMARY KEY (author_id, photo_id, comment_id)
);
