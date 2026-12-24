-- Up Migration

-- An id that counts 1, 2, 3 lets anyone visit every community in turn. As the cmm of Orkut, a new
-- one is a random number, here of 19 digits, as the ids of people.
CREATE FUNCTION new_community_id() RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
  digits text;
  candidate bigint;
BEGIN
  LOOP
    digits := replace(gen_random_uuid()::text, '-', '');
    candidate := 1152921504606846976 +
      ('x' || substr(digits, 1, 12) || substr(digits, 14, 3))::bit(60)::bigint;
    EXIT WHEN NOT EXISTS (SELECT FROM communities WHERE id = candidate);
  END LOOP;
  RETURN candidate;
END
$$;

CREATE TABLE communities (
  id bigint PRIMARY KEY,
  name text NOT NULL CHECK (name <> ''),
  description text NOT NULL CHECK (description <> ''),
  category text NOT NULL,
  language text NOT NULL,
  country text NOT NULL,
  access text NOT NULL CHECK (access IN ('open', 'moderated', 'validated')),
  email_domain text NOT NULL DEFAULT '',
  content text NOT NULL CHECK (content IN ('everyone', 'members')),
  forum text NOT NULL CHECK (forum IN ('shown', 'left only', 'off')),
  polls text NOT NULL CHECK (polls IN ('shown', 'left only', 'off')),
  events text NOT NULL CHECK (events IN ('shown', 'left only', 'off')),
  news boolean NOT NULL DEFAULT false,
  member_count integer NOT NULL DEFAULT 0 CHECK (member_count >= 0),
  photo uuid,
  -- Who created it, for the limit of a day: never shown, and gone when they leave.
  created_by bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((access = 'validated') = (email_domain <> ''))
);
ALTER TABLE communities ALTER COLUMN id SET DEFAULT new_community_id();
CREATE INDEX communities_by_creator ON communities (created_by, created_at) WHERE created_by IS NOT NULL;

-- The owner is the member whose role is "owner": at most one, none once they left Orkult.
CREATE TABLE members (
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  user_id bigint NOT NULL,
  role text NOT NULL CHECK (role IN ('member', 'moderator', 'owner')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);
CREATE UNIQUE INDEX one_owner ON members (community_id) WHERE role = 'owner';
CREATE INDEX members_by_user ON members (user_id);
CREATE INDEX members_newest ON members (community_id, joined_at DESC);
CREATE INDEX moderators ON members (community_id) WHERE role = 'moderator';

-- "participar" in a moderated community, waiting for the owner or a moderator.
CREATE TABLE join_requests (
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  user_id bigint NOT NULL,
  asked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);
CREATE INDEX join_requests_by_user ON join_requests (user_id);

-- The links sent to an address at a validated community's domain. Only the hash of the secret is
-- kept; a link is used once, and the row stays until it would have expired, to count the day's.
CREATE TABLE validations (
  token_hash bytea PRIMARY KEY,
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  user_id bigint NOT NULL,
  asked_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used boolean NOT NULL DEFAULT false
);
CREATE INDEX validations_by_user ON validations (user_id, asked_at);

-- The owner hands the community over to a member, who accepts or refuses it on the home. One
-- offer at a time: a new one replaces the one before.
CREATE TABLE ownership_offers (
  community_id bigint PRIMARY KEY REFERENCES communities ON DELETE CASCADE,
  from_id bigint NOT NULL,
  to_id bigint NOT NULL,
  offered_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ownership_offers_by_receiver ON ownership_offers (to_id);

-- Topics of the forum. Their posts are in Cassandra; here, what the list of topics shows, the one
-- with the latest post first.
CREATE TABLE topics (
  id uuid PRIMARY KEY,
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  author_id bigint NOT NULL,
  title text NOT NULL CHECK (title <> ''),
  -- What the author wrote with the title: it goes only with the whole topic.
  first_post_id uuid NOT NULL,
  post_count integer NOT NULL DEFAULT 0 CHECK (post_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_post_at timestamptz NOT NULL DEFAULT now(),
  last_author_id bigint NOT NULL
);
CREATE INDEX topics_latest ON topics (community_id, last_post_at DESC, id);
CREATE INDEX topics_by_author ON topics (author_id);

-- A post counted in its topic whose row in Cassandra may not be written yet. Written in the
-- transaction that counts it, taken away once Cassandra has it: a post that never got there is
-- uncounted by the cleanup, and an erase waits for its person's to settle.
CREATE TABLE writing_posts (
  post_id uuid PRIMARY KEY,
  topic_id uuid NOT NULL,
  author_id bigint NOT NULL,
  since timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX writing_posts_by_author ON writing_posts (author_id);

CREATE TABLE polls (
  id uuid PRIMARY KEY,
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  author_id bigint NOT NULL,
  question text NOT NULL CHECK (question <> ''),
  total_votes integer NOT NULL DEFAULT 0 CHECK (total_votes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz
);
CREATE INDEX polls_newest ON polls (community_id, created_at DESC, id);
CREATE INDEX polls_by_author ON polls (author_id);

CREATE TABLE poll_options (
  poll_id uuid NOT NULL REFERENCES polls ON DELETE CASCADE,
  position smallint NOT NULL,
  text text NOT NULL CHECK (text <> ''),
  votes integer NOT NULL DEFAULT 0 CHECK (votes >= 0),
  PRIMARY KEY (poll_id, position)
);

-- One vote per member: the key refuses a second, however many arrive at once.
CREATE TABLE poll_votes (
  poll_id uuid NOT NULL REFERENCES polls ON DELETE CASCADE,
  user_id bigint NOT NULL,
  position smallint NOT NULL,
  PRIMARY KEY (poll_id, user_id)
);
CREATE INDEX poll_votes_by_user ON poll_votes (user_id);

CREATE TABLE community_events (
  id uuid PRIMARY KEY,
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  author_id bigint NOT NULL,
  title text NOT NULL CHECK (title <> ''),
  description text NOT NULL DEFAULT '',
  place text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_events_by_start ON community_events (community_id, starts_at);
CREATE INDEX community_events_by_author ON community_events (author_id);

-- What is left to take away outside this database, written in the same transaction that took
-- the rows away: photos in the bucket, and posts in Cassandra.
CREATE TABLE cleanups (
  -- "photo": a photo id; "topic": a topic id, all its posts; "post": "topic/post/author".
  kind text NOT NULL CHECK (kind IN ('photo', 'topic', 'post')),
  target text NOT NULL,
  since timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, target)
);

-- People who left Orkult, so nothing about them is written again.
CREATE TABLE erased_users (
  user_id bigint PRIMARY KEY,
  erased_at timestamptz NOT NULL DEFAULT now()
);

-- Events on their way to Kafka. Debezium reads them in the write-ahead log, so rows are
-- deleted in the same transaction that writes them and the table is always empty.
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  topic text NOT NULL,
  key text NOT NULL,
  payload bytea NOT NULL
);
CREATE PUBLICATION outbox FOR TABLE outbox;
