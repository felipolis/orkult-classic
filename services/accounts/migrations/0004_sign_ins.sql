-- Up Migration

-- The access log: who logged in, from which address and when. Kept six months, as the TAC with
-- the MPF asked in July 2008, and so kept after the account is erased: there is no reference to
-- users on purpose.
CREATE TABLE sign_ins (
  user_id bigint NOT NULL,
  client_address text NOT NULL,
  signed_in_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON sign_ins (user_id, signed_in_at);
CREATE INDEX ON sign_ins (signed_in_at);
