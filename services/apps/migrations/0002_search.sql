-- Up Migration

-- Each time the directory's copy of an app changes for the search, it takes the next number of
-- this sequence: an older copy arriving late at the search never replaces a newer one.
CREATE SEQUENCE search_versions;

ALTER TABLE apps ADD COLUMN search_version bigint NOT NULL DEFAULT nextval('search_versions');
