-- Up Migration

-- Each change the search may care about takes the next number of this sequence: an older copy
-- arriving late at the search never replaces a newer one.
CREATE SEQUENCE search_versions;

-- The members are counted at every join and leave, but told to the search now and then: the
-- count it was last told is kept beside the real one.
ALTER TABLE communities
  ADD COLUMN search_version bigint NOT NULL DEFAULT nextval('search_versions'),
  ADD COLUMN announced_members integer NOT NULL DEFAULT 0,
  -- Whether the search was last told its topics may be found: when that changes, every topic
  -- is told again, with a new version.
  ADD COLUMN announced_topics_shown boolean;
CREATE INDEX communities_count_untold ON communities (id) WHERE member_count <> announced_members;

-- The first post as plain text, for the search: the posts themselves are in Cassandra.
ALTER TABLE topics
  ADD COLUMN search_version bigint NOT NULL DEFAULT nextval('search_versions'),
  ADD COLUMN search_text text NOT NULL DEFAULT '';
