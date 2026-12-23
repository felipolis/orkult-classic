-- Up Migration

-- Where the notices go, when it is not the address of the login (Help, March 2008). Written only
-- once a link sent there was opened.
ALTER TABLE users ADD COLUMN contact_email text CHECK (contact_email = lower(contact_email));

-- A contact address not proven yet, at most one a person. It outlives its link: the home page
-- goes on asking to verify it, with another link or another address.
CREATE TABLE contact_changes (
  user_id bigint PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  email text NOT NULL,
  token_hash bytea NOT NULL,
  expires_at timestamptz NOT NULL
);
