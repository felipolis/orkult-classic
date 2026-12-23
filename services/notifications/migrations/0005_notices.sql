-- Up Migration

-- Help 11830 (March 2008): each kind of notice by e-mail, as a message on Orkult, or both. No
-- value: the default of that kind.
ALTER TABLE email_choices ADD COLUMN by_message boolean;

-- "scrap alerts" (November 2007): the little window that tells of a new scrap on any page.
ALTER TABLE settings ADD COLUMN scrap_alerts boolean NOT NULL DEFAULT true;

-- The notices that went to Mensagens. The key is the id of what caused each: the same cause
-- again finds the message it already became, and sends nothing more.
CREATE TABLE notices (
  cause_id uuid PRIMARY KEY,
  message_id uuid NOT NULL,
  sent boolean NOT NULL DEFAULT false,
  made_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON notices (made_at);
