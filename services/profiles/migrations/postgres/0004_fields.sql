-- Up Migration

-- The fields of profile-fields.ts, one row each, only those filled in. A choice keeps one value,
-- a multiple choice all the options picked, a text one line or several.
CREATE TABLE fields (
  user_id bigint NOT NULL,
  name text NOT NULL,
  "values" text[] NOT NULL CHECK (cardinality("values") > 0),
  PRIMARY KEY (user_id, name)
);

-- Who sees each key; fields sharing a key, such as the address, are shown or hidden together.
CREATE TABLE field_keys (
  user_id bigint NOT NULL,
  key text NOT NULL,
  audience text NOT NULL CHECK (audience IN ('only me', 'friends', 'friends of friends', 'everyone')),
  PRIMARY KEY (user_id, key)
);
