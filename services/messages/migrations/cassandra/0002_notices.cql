-- A notice of Orkult itself, such as "deixou um recado para você": what it is about, for the site
-- to write it in the reader's language. Null in the messages people write.
ALTER TABLE by_folder ADD IF NOT EXISTS notice_kind text;
ALTER TABLE by_folder ADD IF NOT EXISTS notice_detail text;
ALTER TABLE by_folder ADD IF NOT EXISTS notice_target text;
