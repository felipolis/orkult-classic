-- "mensagem para os membros": the owner of a moderated community lets the owner and moderators
-- write to every member (help 11723, 2008).
ALTER TABLE communities ADD COLUMN members_message boolean NOT NULL DEFAULT false;
