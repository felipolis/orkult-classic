-- Up Migration

-- Each change the search may care about takes the next number of this sequence: an older copy of
-- a profile arriving late at the search never replaces a newer one.
CREATE SEQUENCE search_versions;
ALTER TABLE general ADD COLUMN search_version bigint NOT NULL DEFAULT nextval('search_versions');
