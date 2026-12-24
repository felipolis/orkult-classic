-- "adicionar foto" (ago/2007): a scrap may show a photo of its author's album of scraps, kept in
-- Mídia. Only its id is kept here; Mídia says, each time, whether it may still be seen.
ALTER TABLE by_owner ADD photo_id uuid;
ALTER TABLE by_thread ADD photo_id uuid;
