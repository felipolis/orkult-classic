-- Up Migration

-- Marked unsafe by the staff: whoever keeps the safety filter on sees an icon instead.
ALTER TABLE photos ADD COLUMN unsafe boolean NOT NULL DEFAULT false;
