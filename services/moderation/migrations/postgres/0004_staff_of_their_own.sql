-- Up Migration

-- The staff now have accounts of their own, in Equipe, with uuids. What accounts of Orkult did
-- before stays in the record, under a uuid that only holds their old number.
ALTER TABLE audit ALTER COLUMN staff_id TYPE uuid
  USING lpad(to_hex(staff_id), 32, '0')::uuid;

-- None of those accounts comes in any more: what they held goes back to the queue.
ALTER TABLE cases ALTER COLUMN taken_by TYPE uuid USING NULL;
