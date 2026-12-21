-- Up Migration

-- "ocultar visitas" (November 2007): the person leaves no name among the visitors of the pages
-- they open, and sees no names among their own.
ALTER TABLE general ADD COLUMN hides_visits boolean NOT NULL DEFAULT false;
