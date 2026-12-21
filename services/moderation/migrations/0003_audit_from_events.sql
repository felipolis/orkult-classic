-- Up Migration

-- An entry written from an event of another service, such as an app the staff reviewed in
-- Apps: the event's id, so an event read twice is written once.
ALTER TABLE audit ADD COLUMN event_id uuid UNIQUE;
