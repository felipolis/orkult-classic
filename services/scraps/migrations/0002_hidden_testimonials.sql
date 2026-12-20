-- Up Migration

-- Written by someone the owner ignores: kept, so the author sees it waiting like any other and
-- never learns they are ignored, but the owner never sees it and nobody is told of it.
ALTER TABLE testimonials ADD COLUMN hidden boolean NOT NULL DEFAULT false;
ALTER TABLE testimonials ADD CHECK (NOT (hidden AND accepted_at IS NOT NULL));
