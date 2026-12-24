-- Each folder of each person, newest first: a page of "mensagens" is one slice of one partition.
-- Every copy keeps the whole message, as typed; the HTML is made each time it is shown.
CREATE TABLE IF NOT EXISTS by_folder (
  owner_id bigint,
  folder text,
  message_id uuid,
  sender_id bigint,
  -- Whom the sender wrote to, the first few, and how many in all.
  addressed_ids list<bigint>,
  addressed_count int,
  -- Written to the members of this community.
  community_id bigint,
  subject text,
  body text,
  PRIMARY KEY ((owner_id, folder), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);

-- Where each copy is and whether it was read: the row that decides, changed only with a lock.
-- Always written with UPDATE, never INSERT, so once its cells expire with the trash, so does it.
CREATE TABLE IF NOT EXISTS copies (
  owner_id bigint,
  message_id uuid,
  folder text,
  read boolean,
  PRIMARY KEY (owner_id, message_id)
);

-- The copies not read yet. Each is checked against "copies" when they are counted, so one
-- left behind by a fall is never counted, and is taken away there.
CREATE TABLE IF NOT EXISTS unread (
  owner_id bigint,
  message_id uuid,
  PRIMARY KEY (owner_id, message_id)
);

-- Every message each person sent, and who got a copy: to take them all away when they leave.
CREATE TABLE IF NOT EXISTS by_sender (
  sender_id bigint,
  message_id uuid,
  recipient_ids set<bigint>,
  PRIMARY KEY (sender_id, message_id)
);

-- The key of each send and the id its message got, for as long as the site may try again. The
-- request is a hash of whom it goes to, the subject and the text: a key is for one message only.
CREATE TABLE IF NOT EXISTS send_keys (
  sender_id bigint,
  send_key uuid,
  message_id uuid,
  request blob,
  PRIMARY KEY ((sender_id, send_key))
) WITH default_time_to_live = 90000;

-- Copies deleted for good, for longer than Kafka keeps an event: a late copy of the event must
-- not bring one back.
CREATE TABLE IF NOT EXISTS deleted (
  owner_id bigint,
  message_id uuid,
  PRIMARY KEY ((owner_id, message_id))
) WITH default_time_to_live = 1209600;

-- People who left, for the same reason.
CREATE TABLE IF NOT EXISTS erased_users (
  user_id bigint PRIMARY KEY
) WITH default_time_to_live = 1209600;
