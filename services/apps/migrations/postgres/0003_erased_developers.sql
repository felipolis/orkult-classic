-- Up Migration

-- An app whose developer left Orkult keeps only what stops its card being sent again as theirs:
-- its address and title, taken down, with no one behind it.
ALTER TABLE apps ALTER COLUMN developer_id DROP NOT NULL;
