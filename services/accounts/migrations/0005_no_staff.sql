-- Up Migration

-- The staff have accounts of their own in Equipe: an account of Orkult opens no panel.
ALTER TABLE users DROP COLUMN staff;
