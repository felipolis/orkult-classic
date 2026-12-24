-- Each scrapbook, newest first: "Ver 10" reads one slice of one partition, sorted already.
-- The text is kept as it was typed; the HTML is made each time it is shown.
CREATE TABLE IF NOT EXISTS by_owner (
  owner_id bigint,
  scrap_id uuid,
  author_id bigint,
  text text,
  -- The author could send HTML: they were friends, or it was their own page.
  rich boolean,
  root_id uuid,
  -- The owner ignores the author: only the author sees it.
  hidden boolean,
  PRIMARY KEY (owner_id, scrap_id)
) WITH CLUSTERING ORDER BY (scrap_id DESC);

-- Each conversation, under the scrap that opened it, oldest first. A scrap nobody answered
-- is a conversation of one.
CREATE TABLE IF NOT EXISTS by_thread (
  root_id uuid,
  scrap_id uuid,
  owner_id bigint,
  author_id bigint,
  text text,
  rich boolean,
  hidden boolean,
  PRIMARY KEY (root_id, scrap_id)
) WITH CLUSTERING ORDER BY (scrap_id ASC);

-- What each person wrote, on any page: to take it all away when they leave.
CREATE TABLE IF NOT EXISTS by_author (
  author_id bigint,
  scrap_id uuid,
  owner_id bigint,
  root_id uuid,
  PRIMARY KEY (author_id, scrap_id)
);

-- The scraps each page shows to everyone. A job checks them against the rows every night.
CREATE TABLE IF NOT EXISTS counts (
  owner_id bigint PRIMARY KEY,
  total counter
);

-- Hidden scraps, those from someone the owner ignores, by author. Only their author sees them,
-- so only their author counts them: nobody finds out they are ignored by a number.
CREATE TABLE IF NOT EXISTS hidden_counts (
  owner_id bigint,
  author_id bigint,
  total counter,
  PRIMARY KEY (owner_id, author_id)
);

-- When each scrapbook last began to change: the counter check leaves a page being written alone.
CREATE TABLE IF NOT EXISTS page_changes (
  owner_id bigint PRIMARY KEY,
  changed_at timestamp
);

-- Work that only one copy of the service does at a time, held for a while.
CREATE TABLE IF NOT EXISTS leases (
  name text PRIMARY KEY,
  holder uuid
);

-- The key of each send and the id its scrap got, for as long as the site may try again. The
-- request is a hash of the page, the scrap answered and the text: a key is for one scrap only.
CREATE TABLE IF NOT EXISTS send_keys (
  author_id bigint,
  send_key uuid,
  scrap_id uuid,
  root_id uuid,
  request blob,
  PRIMARY KEY ((author_id, send_key))
) WITH default_time_to_live = 90000;

-- Deleted scraps, for longer than Kafka keeps an event: a late copy of the event must not
-- bring one back.
CREATE TABLE IF NOT EXISTS deleted (
  scrap_id uuid PRIMARY KEY
) WITH default_time_to_live = 1209600;

-- People who left, for the same reason.
CREATE TABLE IF NOT EXISTS erased_users (
  user_id bigint PRIMARY KEY
) WITH default_time_to_live = 1209600;
