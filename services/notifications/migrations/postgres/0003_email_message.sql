-- Up Migration

-- Words someone else wrote for the recipient, such as a teaser. Erased with the other personal
-- fields once the e-mail is finished.
ALTER TABLE emails
  ADD COLUMN message text,
  DROP CONSTRAINT emails_check,
  ADD CONSTRAINT emails_check CHECK (
    status = 'waiting' OR (
      recipient IS NULL AND user_id IS NULL AND token IS NULL AND
      sender_id IS NULL AND sender_name IS NULL AND message IS NULL
    )
  );
