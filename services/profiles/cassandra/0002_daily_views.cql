-- "Semana passada" and "Ontem": the views of each day. A counter cannot expire by itself, so the
-- days past the week are erased when the home page's numbers are made again.
CREATE TABLE IF NOT EXISTS daily_view_counts (
  owner_id bigint,
  day date,
  views counter,
  PRIMARY KEY (owner_id, day)
);

-- Kept with the rest of what the home page shows. Rows of before have no value, which reads as 0.
ALTER TABLE recent_visitors ADD IF NOT EXISTS views_last_week bigint;

ALTER TABLE recent_visitors ADD IF NOT EXISTS views_yesterday bigint;
