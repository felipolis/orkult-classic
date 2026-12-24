-- Up Migration

-- E-mails about someone else, such as a friend request: who it is about, by id for the links
-- and by name for the text. Erased with the other personal fields once the e-mail is finished.
ALTER TABLE emails
  ADD COLUMN sender_id bigint,
  ADD COLUMN sender_name text,
  DROP CONSTRAINT emails_check,
  ADD CHECK (
    status = 'waiting' OR (
      recipient IS NULL AND user_id IS NULL AND token IS NULL AND
      sender_id IS NULL AND sender_name IS NULL
    )
  );
CREATE INDEX ON emails (sender_id) WHERE sender_id IS NOT NULL;
