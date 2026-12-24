-- Up Migration

-- What the owner chooses: posts without a name (help 11719, 2008), HTML shown as formatting, and
-- what the news are about (help 75668).
ALTER TABLE communities
  ADD COLUMN anonymous_posts boolean NOT NULL DEFAULT true,
  ADD COLUMN html_formatting boolean NOT NULL DEFAULT false,
  ADD COLUMN news_keywords text NOT NULL DEFAULT '',
  -- When its related communities were last worked out; null before the first time.
  ADD COLUMN related_at timestamptz;
CREATE INDEX communities_by_related ON communities (related_at NULLS FIRST);

-- "Community co-owners" (help, 2008): up to two.
ALTER TABLE members DROP CONSTRAINT members_role_check;
ALTER TABLE members
  ADD CONSTRAINT members_role_check CHECK (role IN ('member', 'moderator', 'co-owner', 'owner'));
DROP INDEX moderators;
CREATE INDEX members_with_a_role ON members (community_id) WHERE role <> 'member';

-- Out of a community until someone who looks after it unbans them (help 11724).
CREATE TABLE bans (
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  user_id bigint NOT NULL,
  banned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);
CREATE INDEX bans_by_user ON bans (user_id);
CREATE INDEX bans_latest ON bans (community_id, banned_at DESC);

-- "comunidades relacionadas" (help 13643 and 13644). The automatic ones are worked out again now
-- and then; what the owner added or removed stays as the owner left it.
CREATE TABLE related_communities (
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  related_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  choice text NOT NULL CHECK (choice IN ('automatic', 'added', 'removed')),
  -- The automatic ones, the closest first.
  position smallint NOT NULL DEFAULT 0,
  chosen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, related_id),
  CHECK (community_id <> related_id)
);
CREATE INDEX related_communities_by_related ON related_communities (related_id);

-- Posted without a name: the author stays here, for whoever wrote it to delete it, for an erase
-- and for the staff, and is told to nobody else.
ALTER TABLE topics
  ADD COLUMN anonymous boolean NOT NULL DEFAULT false,
  ADD COLUMN last_anonymous boolean NOT NULL DEFAULT false,
  -- Whether any of its posts may be anonymous: where to look for them all.
  ADD COLUMN has_anonymous boolean NOT NULL DEFAULT false;
CREATE INDEX topics_with_anonymous ON topics (community_id) WHERE has_anonymous;

-- "excluir todas as mensagens deste usuário" and "excluir mensagens anônimas": what was posted
-- before that moment goes. The row stays a while, so a post still on its way is caught too.
CREATE TABLE sweeps (
  id uuid PRIMARY KEY,
  community_id bigint NOT NULL REFERENCES communities ON DELETE CASCADE,
  -- Null for the anonymous posts of everyone.
  author_id bigint,
  before timestamptz NOT NULL
);
CREATE INDEX sweeps_oldest ON sweeps (before);
CREATE INDEX sweeps_by_author ON sweeps (author_id);

-- Polls as in 2008 (help 60493 and 60494).
ALTER TABLE polls
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN multiple boolean NOT NULL DEFAULT false,
  ADD COLUMN open_to_all boolean NOT NULL DEFAULT false;
ALTER TABLE poll_options ADD COLUMN image uuid;

-- One ballot per person, with one option or more. Nobody who voted before was told that others
-- would see their vote.
ALTER TABLE poll_votes
  ADD COLUMN positions smallint[],
  ADD COLUMN visible boolean NOT NULL DEFAULT false;
UPDATE poll_votes SET positions = ARRAY[position];
ALTER TABLE poll_votes ALTER COLUMN positions SET NOT NULL, DROP COLUMN position;

CREATE TABLE poll_comments (
  id uuid PRIMARY KEY,
  poll_id uuid NOT NULL REFERENCES polls ON DELETE CASCADE,
  author_id bigint NOT NULL,
  text text NOT NULL CHECK (text <> ''),
  written_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX poll_comments_newest ON poll_comments (poll_id, written_at DESC, id);
CREATE INDEX poll_comments_by_author ON poll_comments (author_id);
