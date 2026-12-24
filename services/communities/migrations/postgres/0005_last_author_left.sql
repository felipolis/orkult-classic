-- Up Migration

-- Who wrote last in a topic is no longer written there once they leave Orkult.
ALTER TABLE topics ALTER COLUMN last_author_id DROP NOT NULL;
CREATE INDEX topics_by_last_author ON topics (last_author_id);
