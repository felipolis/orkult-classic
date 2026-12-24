-- Up Migration

-- Where each city someone lives in is on the map, for "friends map" (Help, March 2008): once for
-- each city, however many people live there. "pending" until the worker looks it up.
CREATE TABLE places (
  city text NOT NULL,
  state text NOT NULL,
  country text NOT NULL,
  geo text NOT NULL DEFAULT 'pending' CHECK (geo IN ('pending', 'found', 'not_found')),
  latitude double precision,
  longitude double precision,
  place_after timestamptz NOT NULL DEFAULT now(),
  place_tries integer NOT NULL DEFAULT 0,
  PRIMARY KEY (city, state, country),
  CHECK ((geo = 'found') = (latitude IS NOT NULL AND longitude IS NOT NULL))
);
CREATE INDEX places_to_find ON places (place_after) WHERE geo = 'pending';
CREATE INDEX general_by_place ON general (lower(city), lower(state), country);

INSERT INTO places (city, state, country)
SELECT DISTINCT lower(city), lower(state), country FROM general WHERE city <> '';
