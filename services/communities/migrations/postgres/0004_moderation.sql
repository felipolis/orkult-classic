-- Up Migration

-- Marked unsafe by the staff: whoever keeps the safety filter on sees an icon instead of its
-- photo, is warned before it opens, and does not find it, nor its topics, in the search.
ALTER TABLE communities ADD COLUMN unsafe boolean NOT NULL DEFAULT false;
