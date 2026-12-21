-- Up Migration

-- The privacy tab, for photos: who comments on them, and whether others may tag the person.
-- Absent: friends comment, as in June 2008, and tagging is on.
CREATE TABLE photo_settings (
  user_id bigint PRIMARY KEY,
  commenters text NOT NULL CHECK (commenters IN ('friends', 'friends of friends', 'everyone')),
  taggable boolean NOT NULL
);
