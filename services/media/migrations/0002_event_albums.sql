-- Up Migration

-- "fotos do evento": one album for each event, made with its first photo. It belongs to the
-- owner of the event, each photo to whoever sent it, and Eventos says who sees it and who adds
-- to it. Like the album of scraps, its title is the event's and it has no audience of its own.
ALTER TABLE albums ADD COLUMN event_id uuid;
ALTER TABLE albums DROP CONSTRAINT albums_kind_check;
ALTER TABLE albums ADD CHECK (kind IN ('own', 'scraps', 'event'));
ALTER TABLE albums ADD CHECK ((kind = 'event') = (event_id IS NOT NULL));
CREATE UNIQUE INDEX one_album_per_event ON albums (event_id);
