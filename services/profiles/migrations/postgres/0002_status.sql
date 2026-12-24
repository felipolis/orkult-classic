-- Up Migration

-- The line under the name, as typed. One per person: a new one takes the old one's place, and
-- taking it away deletes the row.
CREATE TABLE status (
  user_id bigint PRIMARY KEY,
  text text NOT NULL CHECK (text <> ''),
  set_at timestamptz NOT NULL DEFAULT now()
);
