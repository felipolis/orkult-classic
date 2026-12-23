-- Up Migration

ALTER TABLE general
  -- "informações do perfil" (settings, privacy): whoever is outside sees only the photo, the
  -- place, the birthday, the age, the relationship and "quem sou eu".
  ADD COLUMN page_audience text NOT NULL DEFAULT 'everyone'
    CHECK (page_audience IN ('friends', 'friends of friends', 'everyone')),
  ADD COLUMN shows_photos boolean NOT NULL DEFAULT true,
  ADD COLUMN shows_videos boolean NOT NULL DEFAULT true,
  -- "mostrar lembretes de aniversário na minha página inicial" (settings, general).
  ADD COLUMN birthday_reminders boolean NOT NULL DEFAULT true,
  -- The boxes under the profile in the order dragged (June 2008), as in profile-boxes.ts.
  ADD COLUMN boxes text[] NOT NULL DEFAULT '{}';

-- When each became a fan, for the list of fans; the ones from before count as of now.
ALTER TABLE fans ADD COLUMN added_at timestamptz NOT NULL DEFAULT now();
