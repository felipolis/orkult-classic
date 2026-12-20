-- Posts of the forum. Comunidades keeps them in Cassandra: many per topic, read in order in slices
-- of one partition, and never changed after they are written. The ids are version 7 uuids, which
-- begin with the moment, so they sort by time.

CREATE TABLE IF NOT EXISTS posts_by_topic (
  topic_id uuid,
  post_id uuid,
  author_id bigint,
  text text,
  PRIMARY KEY (topic_id, post_id)
) WITH CLUSTERING ORDER BY (post_id ASC);

-- What each person wrote, in any topic: to take it all away when they leave.
CREATE TABLE IF NOT EXISTS posts_by_author (
  author_id bigint,
  topic_id uuid,
  post_id uuid,
  PRIMARY KEY (author_id, topic_id, post_id)
);
