-- Up Migration

-- "denunciar spam" on a request: it goes to the receiver's "spam" folder until it expires, and
-- whoever sent it still sees it waiting.
ALTER TABLE requests ADD COLUMN reported_at timestamptz;
