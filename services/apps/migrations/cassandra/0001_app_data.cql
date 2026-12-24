-- What each app keeps of each person (OpenSocial's AppData): a few keys of text, 10 KB in all.
-- One partition per app and person, read whole.
CREATE TABLE IF NOT EXISTS app_data (
  app_id uuid,
  user_id bigint,
  key text,
  value text,
  PRIMARY KEY ((app_id, user_id), key)
);

-- The apps each person keeps data in: to take it all away when they leave.
CREATE TABLE IF NOT EXISTS by_user (
  user_id bigint,
  app_id uuid,
  PRIMARY KEY (user_id, app_id)
);
