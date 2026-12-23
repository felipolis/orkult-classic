-- Posted without a name: the author is kept, and shown to nobody. Rows of before have no value,
-- which reads as false.

ALTER TABLE posts_by_topic ADD IF NOT EXISTS anonymous boolean;

ALTER TABLE posts_by_author ADD IF NOT EXISTS anonymous boolean;
