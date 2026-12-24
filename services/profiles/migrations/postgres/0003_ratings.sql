-- Up Migration

-- Fans: only of a friend, and only while the friendship lasts.
CREATE TABLE fans (
  idol_id bigint NOT NULL,
  fan_id bigint NOT NULL,
  PRIMARY KEY (idol_id, fan_id)
);
CREATE INDEX fans_by_fan ON fans (fan_id);

-- Karma, one row per rater and friend. A rating of nothing at all is no row.
CREATE TABLE ratings (
  rated_id bigint NOT NULL,
  rater_id bigint NOT NULL,
  trusty smallint NOT NULL CHECK (trusty BETWEEN 0 AND 3),
  cool smallint NOT NULL CHECK (cool BETWEEN 0 AND 3),
  sexy smallint NOT NULL CHECK (sexy BETWEEN 0 AND 3),
  PRIMARY KEY (rated_id, rater_id),
  CHECK (trusty + cool + sexy > 0)
);
CREATE INDEX ratings_by_rater ON ratings (rater_id);

-- The sums each profile shows, changed in the same transaction as the rows above.
CREATE TABLE rating_totals (
  user_id bigint PRIMARY KEY,
  fans integer NOT NULL DEFAULT 0 CHECK (fans >= 0),
  raters integer NOT NULL DEFAULT 0 CHECK (raters >= 0),
  trusty integer NOT NULL DEFAULT 0 CHECK (trusty >= 0),
  cool integer NOT NULL DEFAULT 0 CHECK (cool >= 0),
  sexy integer NOT NULL DEFAULT 0 CHECK (sexy >= 0)
);

-- Friendships Amigos said were undone, lowest id first. A fan or a rating asked for while the
-- news was on its way would otherwise outlive the friendship. Made again, the mark goes.
CREATE TABLE friendship_ends (
  low_id bigint NOT NULL,
  high_id bigint NOT NULL,
  PRIMARY KEY (low_id, high_id),
  CHECK (low_id < high_id)
);
