-- The lines of each conversation between two people, numbered from 1. A partition holds a block
-- of 10,000 numbers, so a long friendship never makes one partition too large. Kept a year.
CREATE TABLE IF NOT EXISTS lines (
  conversation_id text,
  block int,
  number bigint,
  author_id bigint,
  text text,
  sent_at timestamp,
  PRIMARY KEY ((conversation_id, block), number)
) WITH CLUSTERING ORDER BY (number DESC) AND default_time_to_live = 31536000;

-- The last number given in each conversation, taken with a lock only one request wins, and when.
CREATE TABLE IF NOT EXISTS conversations (
  conversation_id text PRIMARY KEY,
  last_number bigint,
  last_at timestamp
);

-- How far each of the two has seen the conversation. It only moves forward.
CREATE TABLE IF NOT EXISTS reads (
  conversation_id text,
  user_id bigint,
  read_until bigint,
  PRIMARY KEY (conversation_id, user_id)
);

-- The id each page gives a line, so a second try finds the same number. Held 30 seconds while
-- the line is being numbered, then a day.
CREATE TABLE IF NOT EXISTS client_ids (
  conversation_id text,
  client_id uuid,
  author_id bigint,
  text text,
  number bigint,
  sent_at timestamp,
  PRIMARY KEY (conversation_id, client_id)
);

-- Whom each person talked with: the windows that open on their return, and what goes when they
-- leave Orkult.
CREATE TABLE IF NOT EXISTS talks (
  user_id bigint,
  with_id bigint,
  PRIMARY KEY (user_id, with_id)
) WITH default_time_to_live = 31536000;

-- People who left: nothing is written for them again.
CREATE TABLE IF NOT EXISTS erased_users (
  user_id bigint PRIMARY KEY
);
