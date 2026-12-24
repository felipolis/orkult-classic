-- Up Migration

ALTER TABLE general
  -- Marked unsafe by the staff: whoever keeps the safety filter on sees an icon and a warning.
  ADD COLUMN unsafe boolean NOT NULL DEFAULT false,
  -- The account was removed by the staff: the profile shows to nobody, as if gone, until Contas
  -- erases it six months on.
  ADD COLUMN removed boolean NOT NULL DEFAULT false;
